import type { OrderStatus, PaymentMethod, PaymentStatus } from "@/app/generated/prisma/enums";

export const orderStatusLabels: Record<OrderStatus, string> = {
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  PROCESSING: "Processing",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  ATTEMPT_FAILED: "Delivery attempt failed",
  REDELIVERY_SCHEDULED: "Redelivery scheduled",
  RETURN_IN_TRANSIT: "Return in transit",
  RETURNED: "Returned to sender",
};

export const paymentStatusLabels: Record<PaymentStatus, string> = {
  PENDING: "Pending",
  PAID: "Paid",
  FAILED: "Failed",
  REFUNDED: "Refunded",
};

export const paymentMethodLabels: Record<PaymentMethod, string> = {
  COD: "Cash on Delivery",
  ONLINE: "Online",
};

const orderStatusStyles: Record<OrderStatus, string> = {
  PENDING: "bg-amber-50 text-amber-800",
  CONFIRMED: "bg-green-50 text-green-800",
  PROCESSING: "bg-blue-50 text-blue-800",
  SHIPPED: "bg-indigo-50 text-indigo-800",
  DELIVERED: "bg-emerald-100 text-emerald-900",
  ATTEMPT_FAILED: "bg-amber-100 text-amber-900",
  REDELIVERY_SCHEDULED: "bg-blue-100 text-blue-900",
  RETURN_IN_TRANSIT: "bg-orange-100 text-orange-900",
  RETURNED: "bg-gray-100 text-gray-700",
  CANCELLED: "bg-gray-100 text-gray-700",
};

const paymentStatusStyles: Record<PaymentStatus, string> = {
  PENDING: "bg-amber-50 text-amber-800",
  PAID: "bg-green-50 text-green-800",
  FAILED: "bg-red-50 text-red-800",
  REFUNDED: "bg-gray-100 text-gray-700",
};

export const orderDateFormat = new Intl.DateTimeFormat("en-PK", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Karachi",
});

export function StatusBadge({ status, kind }: { status: OrderStatus; kind: "order" } | { status: PaymentStatus; kind: "payment" }) {
  const style = kind === "order" ? orderStatusStyles[status] : paymentStatusStyles[status];
  const label = kind === "order" ? orderStatusLabels[status] : paymentStatusLabels[status];
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${style}`}>{label}</span>;
}
