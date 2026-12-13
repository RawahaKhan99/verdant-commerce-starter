import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getAdminIdentity } from "@/lib/admin-auth";
import { isDeliveryInput, readDeliveryDetails, readHandoverTime } from "@/lib/order-delivery";
import { getOrderStatusAction, isOrderStatus, isValidOrderId } from "@/lib/order-status";
import { availableOutcomes, isDeliveryOutcome, validRedeliveryDate } from "@/lib/delivery-outcome";
import { InventoryRestorationError, restoreStock } from "@/lib/restore-order-stock";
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
      Object.keys(body).some(key => !["expectedStatus", "nextStatus", "delivery", "handoverTime", "revision", "reason", "redeliveryDate", "restock"].includes(key))) {
      return errorResponse("Provide valid expectedStatus and nextStatus values.", 400);
    }
    const { expectedStatus, nextStatus } = body;
    const revision = "revision" in body ? body.revision : 0;
    if (typeof revision !== "number" || !Number.isInteger(revision) || revision < 0 || revision > 2147483646 ||
        ((isDeliveryOutcome(nextStatus) || isDeliveryOutcome(expectedStatus)) && !("revision" in body))) {
      return errorResponse("Refresh the order to obtain its current delivery revision.", 400);
    }
    const reason = "reason" in body && typeof body.reason === "string" ? body.reason.trim() : "";
    if (nextStatus === "ATTEMPT_FAILED" ? !reason || reason.length > 240 || /[\p{Cc}\p{Cs}]/u.test(reason) : "reason" in body) {
      return errorResponse("Provide a single-line reason of up to 240 characters only for a failed attempt.", 400);
    }
    const redeliveryDate = "redeliveryDate" in body ? body.redeliveryDate : undefined;
    if (nextStatus === "REDELIVERY_SCHEDULED" ? !validRedeliveryDate(redeliveryDate) : "redeliveryDate" in body) {
      return errorResponse("Choose today or a later redelivery date in Pakistan.", 400);
    }
    const restock = "restock" in body ? body.restock : undefined;
    if (nextStatus === "RETURNED" ? typeof restock !== "boolean" : "restock" in body) {
      return errorResponse("Choose whether to restock when confirming physical receipt.", 400);
    }
    const shipping = nextStatus === "SHIPPED";
    if (!shipping && "handoverTime" in body) return errorResponse("Handover time is only available for dispatch.", 400);
    const delivery = "delivery" in body ? body.delivery : {};
    if ("delivery" in body && (nextStatus !== "SHIPPED" || !isDeliveryInput(delivery))) {
      return errorResponse("Provide delivery details only when marking the order as shipped.", 400);
    }
    const { details, errors } = readDeliveryDetails(delivery);
    if (shipping && !details.courierName) errors.courierName ??= "Enter the delivery provider’s name.";
    if (Object.keys(errors).length) {
      return NextResponse.json({ error: "Check the delivery details.", fieldErrors: errors }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.order.findUnique({ where: { id }, select: { status: true, createdAt: true, stockDeductedAt: true, orderNumber: true, deliveryRevision: true } });
      if (!current) return { kind: "missing" } as const;
      if (current.status !== expectedStatus || current.deliveryRevision !== revision) return { kind: "stale" } as const;
      const allowed = isDeliveryOutcome(nextStatus)
        ? availableOutcomes(current.status).includes(nextStatus)
        : getOrderStatusAction(current.status)?.next === nextStatus;
      if (!allowed) return { kind: "invalid" } as const;

      const handedOverAt = shipping ? readHandoverTime("handoverTime" in body ? body.handoverTime : undefined, new Date()) : null;
      if (shipping && (!handedOverAt || handedOverAt < current.createdAt)) return { kind: "invalidTime" } as const;

      // PostgreSQL checks the expected status again if a concurrent writer wins the row lock.
      const [order] = await tx.order.updateManyAndReturn({
        where: { id, status: expectedStatus, deliveryRevision: revision },
        data: { status: nextStatus, ...(isDeliveryOutcome(nextStatus) ? { deliveryRevision: { increment: 1 } } : {}), ...(shipping ? { ...details, handedOverAt } : {}) },
        select: { status: true, updatedAt: true },
      });
      if (!order) return { kind: "stale" } as const;

      let productSlugs: string[] = [];
      if (restock === true) {
        if (!current.stockDeductedAt || await tx.stockMovement.findFirst({
          where: { orderId: id, reason: { in: ["CANCELLATION_RESTORATION", "RETURN_RESTORATION"] } }, select: { id: true },
        })) throw new InventoryRestorationError();
        const restoration = await restoreStock(tx, "RETURN_RESTORATION", {
          orderId: id, orderNumber: current.orderNumber, adminId: admin.adminId, adminName: admin.adminName,
        });
        productSlugs = restoration.productSlugs;
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: id,
          adminId: admin.adminId,
          fromStatus: expectedStatus,
          deliveryRevision: revision,
          attemptReason: reason || null,
          redeliveryDate: typeof redeliveryDate === "string" ? redeliveryDate : null,
          restocked: typeof restock === "boolean" ? restock : null,
          toStatus: order.status,
          createdAt: order.updatedAt,
        },
      });
      return { kind: "updated", order, productSlugs } as const;
    }, { isolationLevel: "ReadCommitted", maxWait: 10000, timeout: 20000 });

    switch (result.kind) {
      case "missing": return errorResponse("Order not found.", 404);
      case "stale": return staleOrderResponse();
      case "invalid": return errorResponse("This status transition is unavailable.", 409);
      case "invalidTime":
        return NextResponse.json({ error: "Check the handover time.", fieldErrors: {
          handoverTime: "Enter a valid Pakistan time between order placement and now.",
        } }, { status: 400 });
      case "updated":
        if (result.productSlugs.length) {
          revalidatePath("/admin/inventory");
          revalidatePath("/admin/dashboard/products");
          revalidatePath("/products");
          for (const slug of result.productSlugs) revalidatePath(`/products/${encodeURIComponent(slug)}`);
        }
        revalidatePath("/admin/dashboard/orders");
        revalidatePath(`/admin/dashboard/orders/${id}`);
        return NextResponse.json({ order: result.order });
    }
  } catch (error) {
    if (error instanceof InventoryRestorationError) return errorResponse("Stock restoration is unavailable. Review the recorded deduction, prior movements and quantities.", 409);
    console.error("Failed to update order status.");
    return errorResponse("Unable to update the order status. Please try again.", 500);
  }
}
