import type { OrderStatus, PaymentMethod, PaymentStatus } from "@/app/generated/prisma/enums";

export const fulfillmentStages = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"] as const;

export type TrackingSnapshot = {
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  timestamps: Partial<Record<OrderStatus, string>>;
};

export type CustomerOrder = TrackingSnapshot & { paymentMethod: PaymentMethod };

export function isFinalOrderStatus(status: OrderStatus) {
  return status === "DELIVERED" || status === "CANCELLED";
}
