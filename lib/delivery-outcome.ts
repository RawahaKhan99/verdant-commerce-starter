import type { OrderStatus } from "@/app/generated/prisma/enums";

export const outcomeActions = {
  ATTEMPT_FAILED: "Record failed attempt",
  REDELIVERY_SCHEDULED: "Schedule redelivery",
  RETURN_IN_TRANSIT: "Start return to sender",
  RETURNED: "Confirm physical receipt",
} as const;

export type DeliveryOutcome = keyof typeof outcomeActions;

export function isDeliveryOutcome(status: OrderStatus): status is DeliveryOutcome {
  return Object.hasOwn(outcomeActions, status);
}

export function availableOutcomes(status: OrderStatus): DeliveryOutcome[] {
  switch (status) {
    case "SHIPPED": return ["ATTEMPT_FAILED", "REDELIVERY_SCHEDULED", "RETURN_IN_TRANSIT"];
    case "ATTEMPT_FAILED": return ["REDELIVERY_SCHEDULED", "RETURN_IN_TRANSIT"];
    case "REDELIVERY_SCHEDULED": return ["ATTEMPT_FAILED", "RETURN_IN_TRANSIT"];
    case "RETURN_IN_TRANSIT": return ["RETURNED"];
    default: return [];
  }
}

export function validRedeliveryDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const day = new Date(value + "T00:00:00Z");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi",
    year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return Number.isFinite(day.getTime()) && day.toISOString().startsWith(value) && value >= today;
}
