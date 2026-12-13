import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/app/generated/prisma/client";
import { getAdminIdentity } from "@/lib/admin-auth";
import { getCancellationBlock, readCancellationReason } from "@/lib/order-cancellation";
import { isOrderStatus, isValidOrderId } from "@/lib/order-status";
import { prisma } from "@/lib/prisma";
import { restoreStock, InventoryRestorationError } from "@/lib/restore-order-stock";
import { isOrderMutationOriginAllowed, orderMutationError, staleOrderResponse } from "../../mutation";

export const runtime = "nodejs";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!isOrderMutationOriginAllowed(request)) {
    return orderMutationError("Send cancellation requests from the admin dashboard.", 403);
  }

  try {
    const admin = await getAdminIdentity();
    if (admin.access === "unauthenticated") return orderMutationError("Sign in to cancel the order.", 401);
    if (admin.access !== "authorized") return orderMutationError("An active administrator account is required.", 403);

    const { id } = await params;
    if (!isValidOrderId(id)) return orderMutationError("Invalid order ID.", 400);

    const contentType = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
    if (contentType !== "application/json") return orderMutationError("Send the cancellation request as JSON.", 400);

    const body: unknown = await request.json().catch(() => null);
    if (typeof body !== "object" || body === null ||
      !("expectedStatus" in body) || !isOrderStatus(body.expectedStatus) ||
      !("reason" in body) || Object.keys(body).some(key => !["expectedStatus", "reason", "note"].includes(key))) {
      return orderMutationError("Provide a valid expected status and cancellation reason.", 400);
    }
    const { expectedStatus } = body;
    const cancellation = readCancellationReason(body.reason, "note" in body ? body.note : undefined);
    if (cancellation.error !== undefined) return orderMutationError(cancellation.error, 400);

    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.order.findUnique({
        where: { id },
        select: { status: true, paymentMethod: true, paymentStatus: true },
      });
      if (!current) return { kind: "missing" } as const;
      if (current.status !== expectedStatus) return { kind: "stale" } as const;
      const blocked = getCancellationBlock(current);
      if (blocked) return { kind: "blocked", error: blocked } as const;

      const [updatedOrder] = await tx.order.updateManyAndReturn({
        where: { id, status: expectedStatus, paymentMethod: current.paymentMethod, paymentStatus: current.paymentStatus },
        data: { status: "CANCELLED" },
        select: { status: true, updatedAt: true, stockDeductedAt: true, orderNumber: true },
      });
      if (!updatedOrder) return { kind: "stale" } as const;
      const { stockDeductedAt, orderNumber, ...order } = updatedOrder;

      // A legacy order can be cancelled even when its stock deduction is unverified.
      const restoration = stockDeductedAt
        ? await restoreStock(tx, "CANCELLATION_RESTORATION", { orderId: id, orderNumber, adminId: admin.adminId, adminName: admin.adminName })
        : { restoredUnits: 0, productSlugs: [] };

      await tx.orderStatusHistory.create({
        data: {
          orderId: id,
          adminId: admin.adminId,
          fromStatus: expectedStatus,
          toStatus: order.status,
          createdAt: order.updatedAt,
          cancellationReason: cancellation.reason,
          cancellationNote: cancellation.note,
        },
      });
      return { kind: "cancelled", order, ...restoration } as const;
    }, { isolationLevel: "ReadCommitted", maxWait: 10000, timeout: 20000 });

    if (result.kind === "missing") return orderMutationError("Order not found.", 404);
    if (result.kind === "stale") return staleOrderResponse();
    if (result.kind === "blocked") return orderMutationError(result.error, 409);

    revalidatePath("/admin/dashboard/orders");
    revalidatePath(`/admin/dashboard/orders/${id}`);
    if (result.productSlugs.length > 0) {
      revalidatePath("/admin/dashboard/products");
      revalidatePath("/products");
      for (const slug of result.productSlugs) {
        revalidatePath(`/products/${encodeURIComponent(slug)}`);
      }
    }
    return NextResponse.json({ order: result.order, restoredUnits: result.restoredUnits });
  } catch (error) {
    if (error instanceof InventoryRestorationError) {
      return orderMutationError("Inventory could not be restored. Review the saved order items and product stock.", 409);
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return staleOrderResponse();
    }
    console.error("Failed to cancel order.");
    return orderMutationError("Unable to cancel the order. Refresh the order and try again.", 500);
  }
}
