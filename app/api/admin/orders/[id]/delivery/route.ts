import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getAdminIdentity } from "@/lib/admin-auth";
import { isDeliveryInput, readDeliveryDetails } from "@/lib/order-delivery";
import { isValidOrderId } from "@/lib/order-status";
import { prisma } from "@/lib/prisma";
import { isOrderMutationOriginAllowed, orderMutationError } from "../../mutation";

export const runtime = "nodejs";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!isOrderMutationOriginAllowed(request)) {
    return orderMutationError("Send order updates from the admin dashboard.", 403);
  }

  try {
    const admin = await getAdminIdentity();
    if (admin.access === "unauthenticated") return orderMutationError("Sign in to update delivery details.", 401);
    if (admin.access !== "authorized") return orderMutationError("An active administrator account is required.", 403);

    const { id } = await params;
    if (!isValidOrderId(id)) return orderMutationError("Invalid order ID.", 400);
    const contentType = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
    if (contentType !== "application/json") return orderMutationError("Send the delivery update as JSON.", 400);

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Object.keys(body).length !== 2 ||
      !("delivery" in body) || !isDeliveryInput(body.delivery) ||
      !("expectedDelivery" in body) || !isDeliveryInput(body.expectedDelivery) ||
      !Object.hasOwn(body.expectedDelivery, "courierName") || !Object.hasOwn(body.expectedDelivery, "trackingNumber")) {
      return orderMutationError("Provide delivery details and the previously saved values.", 400);
    }

    const { details, errors } = readDeliveryDetails(body.delivery);
    const expected = readDeliveryDetails(body.expectedDelivery);
    if (Object.keys(expected.errors).length) return orderMutationError("Invalid previously saved delivery details.", 400);
    if (Object.keys(errors).length) {
      return NextResponse.json({ error: "Check the delivery details.", fieldErrors: errors }, { status: 400 });
    }

    // A concurrent correction or delivery transition must still match this condition after taking the row lock.
    const result = await prisma.order.updateMany({
      where: { id, status: "SHIPPED", ...expected.details, trackingUrl: expected.details.trackingUrl ?? null, ...(!details.courierName ? { handedOverAt: null } : {}) },
      data: { ...details, trackingUrl: details.trackingUrl ?? null },
    });
    if (!result.count) {
      const current = await prisma.order.findUnique({ where: { id }, select: { status: true, handedOverAt: true } });
      if (!current) return orderMutationError("Order not found.", 404);
      if (current.status === "SHIPPED" && current.handedOverAt && !details.courierName) {
        return orderMutationError("A recorded dispatch requires a delivery provider.", 400);
      }
      const error = current.status === "SHIPPED"
        ? "Delivery details changed. Refresh the order before trying again."
        : "Only shipped orders can be edited. Refresh to see the current status.";
      return NextResponse.json({ error, code: "STALE_DELIVERY" }, { status: 409 });
    }
    revalidatePath(`/admin/dashboard/orders/${id}`);
    return NextResponse.json({ delivery: details });
  } catch {
    console.error("Failed to update order delivery details.");
    return orderMutationError("Unable to update delivery details. Please try again.", 500);
  }
}
