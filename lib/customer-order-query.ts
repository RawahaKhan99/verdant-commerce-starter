import { Prisma } from "@/app/generated/prisma/client";
import type { OrderStatus } from "@/app/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { fulfillmentStages, type CustomerOrder, type TrackingSnapshot } from "./customer-order-tracking";

export async function readCustomerOrder(orderNumber: string): Promise<CustomerOrder | null> {
  // Prisma may load history separately. Use the same database snapshot for both reads.
  const [order] = await prisma.$transaction([prisma.order.findUnique({
    where: { orderNumber },
    select: {
      status: true,
      paymentMethod: true,
      paymentStatus: true,
      createdAt: true,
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
  return { status: order.status, paymentStatus: order.paymentStatus, paymentMethod: order.paymentMethod, timestamps };
}

export function logCustomerOrderError(error: unknown) {
  const code = error instanceof Prisma.PrismaClientKnownRequestError ? error.code : "unexpected";
  console.error("Failed to read order tracking", code);
}
