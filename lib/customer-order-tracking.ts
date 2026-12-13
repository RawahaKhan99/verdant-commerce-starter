import type { OrderStatus, PaymentMethod, PaymentStatus } from "@/app/generated/prisma/enums";
import type { DeliveryDetails } from "./order-delivery";

export const fulfillmentStages = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"] as const;

export type TrackingSnapshot = {
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  timestamps: Partial<Record<OrderStatus, string>>;
  delivery?: DeliveryDetails;
  shipmentUpdates?: { status: OrderStatus; at: string; redeliveryDate?: string }[];
};

export type CustomerOrder = TrackingSnapshot & { paymentMethod: PaymentMethod; subtotal: number; deliveryFee: number; total: number };

export function isFinalOrderStatus(status: OrderStatus) {
  return status === "DELIVERED" || status === "CANCELLED" || status === "RETURNED";
}
