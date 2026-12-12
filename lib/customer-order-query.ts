import { Prisma } from "@/app/generated/prisma/client";
import type { OrderStatus } from "@/app/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { fulfillmentStages, type CustomerOrder, type TrackingSnapshot } from "./customer-order-tracking";

export async function readCustomerOrder(orderNumber: string): Promise<CustomerOrder | null> {
  // Prisma may load history separately. Use the same database snapshot for both reads.
  const [order] = await prisma.$transaction([prisma.order.findUnique({
    where: { orderNumber },
    select: {
      status: true, subtotal: true, deliveryFee: true, total: true,
      paymentMethod: true,
      paymentStatus: true,
      createdAt: true,
      courierName: true,
      trackingNumber: true,
      statusHistory: {
        orderBy: { createdAt: "asc" },
        select: { toStatus: true, createdAt: true },
      },
    },
  })], { isolationLevel: "RepeatableRead" });
  if (!order) return null;

  const visibleStages = new Set<OrderStatus>(order.status === "CANCELLED"
    ? ["CANCELLED"]
    : fulfillmentStages.slice(0, fulfillmentStages.indexOf(order.status) + 1));
  const timestamps: TrackingSnapshot["timestamps"] = {};
  if (visibleStages.has("PENDING")) timestamps.PENDING = order.createdAt.toISOString();
  for (const event of order.statusHistory) {
    if (visibleStages.has(event.toStatus)) timestamps[event.toStatus] ??= event.createdAt.toISOString();
  }
  const { status, paymentStatus, paymentMethod, courierName, trackingNumber } = order;
  const delivery = visibleStages.has("SHIPPED") && (courierName || trackingNumber)
    ? { courierName, trackingNumber }
    : undefined;
  return { status, paymentStatus, paymentMethod, timestamps, delivery,
    subtotal: order.subtotal.toNumber(), deliveryFee: order.deliveryFee.toNumber(), total: order.total.toNumber() };
}

export function logCustomerOrderError(error: unknown) {
  const code = error instanceof Prisma.PrismaClientKnownRequestError ? error.code : "unexpected";
  console.error("Failed to read order tracking", code);
}
