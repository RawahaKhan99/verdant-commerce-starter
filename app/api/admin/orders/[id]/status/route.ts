import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getAdminIdentity } from "@/lib/admin-auth";
import { isDeliveryInput, readDeliveryDetails } from "@/lib/order-delivery";
import { getOrderStatusAction, isOrderStatus, isValidOrderId } from "@/lib/order-status";
import { prisma } from "@/lib/prisma";
import { isOrderMutationOriginAllowed, orderMutationError as errorResponse, staleOrderResponse } from "../../mutation";

export const runtime = "nodejs";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!isOrderMutationOriginAllowed(request)) {
    return errorResponse("Send order updates from the admin dashboard.", 403);
  }

  try {
    const admin = await getAdminIdentity();
    if (admin.access === "unauthenticated") return errorResponse("Sign in to update the order status.", 401);
    if (admin.access !== "authorized") return errorResponse("An active administrator account is required.", 403);

    const { id } = await params;
    if (!isValidOrderId(id)) return errorResponse("Invalid order ID.", 400);

    const contentType = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
    if (contentType !== "application/json") return errorResponse("Send the status update as JSON.", 400);

    const body: unknown = await request.json().catch(() => null);
    if (typeof body !== "object" || body === null ||
      !("expectedStatus" in body) || !isOrderStatus(body.expectedStatus) ||
      !("nextStatus" in body) || !isOrderStatus(body.nextStatus) ||
      Object.keys(body).some(key => !["expectedStatus", "nextStatus", "delivery"].includes(key))) {
      return errorResponse("Provide valid expectedStatus and nextStatus values.", 400);
    }
    const { expectedStatus, nextStatus } = body;
    const delivery = "delivery" in body ? body.delivery : {};
    if ("delivery" in body && (nextStatus !== "SHIPPED" || !isDeliveryInput(delivery))) {
      return errorResponse("Provide delivery details only when marking the order as shipped.", 400);
    }
    const { details, errors } = readDeliveryDetails(delivery);
    if (Object.keys(errors).length) {
      return NextResponse.json({ error: "Check the delivery details.", fieldErrors: errors }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.order.findUnique({ where: { id }, select: { status: true } });
      if (!current) return { kind: "missing" } as const;
      if (current.status !== expectedStatus) return { kind: "stale" } as const;
      if (getOrderStatusAction(current.status)?.next !== nextStatus) return { kind: "invalid" } as const;

      // PostgreSQL checks the expected status again if a concurrent writer wins the row lock.
      const [order] = await tx.order.updateManyAndReturn({
        where: { id, status: expectedStatus },
        data: { status: nextStatus, ...(nextStatus === "SHIPPED" ? details : {}) },
        select: { status: true, updatedAt: true },
      });
      if (!order) return { kind: "stale" } as const;

      await tx.orderStatusHistory.create({
        data: {
          orderId: id,
          adminId: admin.adminId,
          fromStatus: expectedStatus,
          toStatus: order.status,
          createdAt: order.updatedAt,
        },
      });
      return { kind: "updated", order } as const;
    }, { isolationLevel: "ReadCommitted" });

    switch (result.kind) {
      case "missing": return errorResponse("Order not found.", 404);
      case "stale": return staleOrderResponse();
      case "invalid": return errorResponse("This status transition is unavailable.", 409);
      case "updated":
        revalidatePath("/admin/dashboard/orders");
        revalidatePath(`/admin/dashboard/orders/${id}`);
        return NextResponse.json({ order: result.order });
    }
  } catch {
    console.error("Failed to update order status.");
    return errorResponse("Unable to update the order status. Please try again.", 500);
  }
}
