import { OrderStatus } from "@/app/generated/prisma/enums";

type StatusAction = { next: OrderStatus; label: string; description: string; warning?: string };

const actions: Partial<Record<OrderStatus, StatusAction>> = {
  PENDING: {
    next: OrderStatus.CONFIRMED,
    label: "Confirm Order",
    description: "Accept the order for fulfillment.",
  },
  CONFIRMED: {
    next: OrderStatus.PROCESSING,
    label: "Start Processing",
    description: "Begin preparing the items for shipment.",
  },
  PROCESSING: {
    next: OrderStatus.SHIPPED,
    label: "Record dispatch",
    description: "Record that the order has left for delivery.",
  },
  SHIPPED: {
    next: OrderStatus.DELIVERED,
    label: "Mark as Delivered",
    description: "Record that the order has reached the customer.",
    warning: "Delivered is a final status. This action cannot be undone.",
  },
};

export function getOrderStatusAction(status: OrderStatus) {
  if (status === "ATTEMPT_FAILED" || status === "REDELIVERY_SCHEDULED") return actions.SHIPPED;
  return actions[status];
}

export function isOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === "string" && Object.hasOwn(OrderStatus, value);
}

export function isValidOrderId(id: string) {
  return /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}
