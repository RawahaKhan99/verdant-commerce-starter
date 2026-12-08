import type { OrderCancellationReason, OrderStatus, PaymentMethod, PaymentStatus } from "@/app/generated/prisma/enums";

export const cancellationReasonLabels: Record<OrderCancellationReason, string> = {
  CUSTOMER_REQUEST: "Customer requested cancellation",
  CUSTOMER_UNAVAILABLE: "Customer unavailable",
  INCORRECT_INFORMATION: "Incorrect order information",
  DUPLICATE_ORDER: "Duplicate order",
  UNABLE_TO_FULFILL: "Unable to fulfill order",
  OTHER: "Other",
};

export const cancellationNoteLimit = 240;
const cancellableStatuses = new Set<OrderStatus>(["PENDING", "CONFIRMED", "PROCESSING"]);

export function getCancellationBlock({ status, paymentMethod, paymentStatus }: {
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
}): string | undefined {
  if (status === "CANCELLED") return "This order is already cancelled.";
  if (!cancellableStatuses.has(status)) return "Cancellation is available before shipment.";
  if (paymentMethod !== "COD") return "Cancellation is available for Cash on Delivery orders only.";
  if (paymentStatus === "PAID") return "This order has already been paid.";
  if (paymentStatus === "REFUNDED") return "This order has already been refunded.";
  if (paymentStatus !== "PENDING") return "Cancellation requires a pending payment. This payment status is unsupported.";
}

export function readCancellationReason(reason: unknown, note: unknown) {
  if (typeof reason !== "string" || !Object.hasOwn(cancellationReasonLabels, reason)) {
    return { error: "Choose a valid cancellation reason." };
  }
  if (note !== undefined && typeof note !== "string") return { error: "The cancellation note must be text." };

  const text = note?.trim() ?? "";
  if (reason === "OTHER" && !text) return { error: "Enter a short explanation for Other." };
  if (reason !== "OTHER" && text) return { error: "A note is available when the reason is Other." };
  if (text.length > cancellationNoteLimit || /[\x00-\x1f\x7f]/.test(text)) {
    return { error: `Enter a single-line explanation of up to ${cancellationNoteLimit} characters.` };
  }
  return { reason: reason as OrderCancellationReason, note: text || null };
}
