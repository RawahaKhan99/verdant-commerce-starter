import { Prisma } from "@/app/generated/prisma/client";
import type { OrderStatus, PaymentMethod, PaymentStatus } from "@/app/generated/prisma/enums";
import { settlementFields, settlementLabels, type SettlementField } from "./settlement-fields";
import { formatPrice } from "./format-price";

export const settlementStatuses: OrderStatus[] = [
  "SHIPPED", "ATTEMPT_FAILED", "REDELIVERY_SCHEDULED", "RETURN_IN_TRANSIT", "RETURNED", "DELIVERED",
];
export const settlementScope = { paymentMethod: "COD", currency: "PKR", status: { in: settlementStatuses } } as const;
export const codSettlementStatuses = [
  "Undetermined", "Awaiting remittance", "Partially settled", "Fully settled",
  "No remittance due", "Over-remitted", "Needs review",
] as const;
export type CodSettlementStatus = typeof codSettlementStatuses[number];

export type SettlementAmounts = Record<SettlementField, Prisma.Decimal | null>;
export const settlementSelect = { codCollected: true, actualDeliveryCost: true, courierWithheld: true, payoutReceived: true } as const;

export function readSettlement(data: Record<string, unknown>) {
  const amounts: SettlementAmounts = { codCollected: null, actualDeliveryCost: null, courierWithheld: null, payoutReceived: null };
  for (const field of settlementFields) {
    const input = data[field];
    if (typeof input !== "string") return { error: "Submit all four fields. Leave unknown figures blank." } as const;
    const text = input.trim();
    if (!text) continue;
    if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(text)) return { error: `${settlementLabels[field]} must be between 0 and 99,999,999.99 PKR with up to two decimals.` } as const;
    amounts[field] = new Prisma.Decimal(text);
  }
  if (amounts.courierWithheld && amounts.actualDeliveryCost && amounts.courierWithheld.gt(amounts.actualDeliveryCost)) {
    return { error: "The withheld fee exceeds the total actual courier charge." } as const;
  }
  return { amounts } as const;
}

export function settlementSnapshot(amounts: SettlementAmounts) {
  return Object.fromEntries(settlementFields.map(field => [field, amounts[field]?.toFixed(2) ?? null]));
}

export const money = (value: Prisma.Decimal) => formatPrice(value.toNumber(), 2);

type SettlementOrder = SettlementAmounts & {
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  currency: string;
  total: Prisma.Decimal;
};

function collectionStatus(collected: Prisma.Decimal | null, total: Prisma.Decimal) {
  if (collected === null) return "Collection unrecorded";
  if (collected.isZero()) return "Zero collected";
  if (collected.lt(total)) return "Partially collected";
  if (collected.eq(total)) return "Paid in full";
  return "Collection overage";
}

function remittanceStatus(balance: Prisma.Decimal | null, received: Prisma.Decimal | null): CodSettlementStatus {
  if (balance === null) return "Undetermined";
  if (balance.lt(0)) return "Over-remitted";
  if (balance.isZero()) return received?.isZero() ? "No remittance due" : "Fully settled";
  return received?.isZero() ? "Awaiting remittance" : "Partially settled";
}

export function reconcile(order: SettlementOrder) {
  if (order.paymentMethod !== settlementScope.paymentMethod || order.currency !== settlementScope.currency) return null;

  const { status, paymentStatus, total, codCollected, actualDeliveryCost, courierWithheld, payoutReceived } = order;
  const collection = collectionStatus(codCollected, total);
  const netCollection = codCollected !== null && courierWithheld !== null ? codCollected.minus(courierWithheld) : null;
  const withheldExceedsCollection = netCollection?.lt(0);
  const remittance = withheldExceedsCollection ? null : netCollection;
  const balance = remittance !== null && payoutReceived !== null ? remittance.minus(payoutReceived) : null;
  const billedPortion = actualDeliveryCost !== null && courierWithheld !== null
    ? actualDeliveryCost.minus(courierWithheld) : null;
  const withheldExceedsCost = billedPortion?.lt(0);
  const unsupportedPayment = paymentStatus === "PAID"
    ? collection !== "Paid in full" && collection !== "Collection overage"
    : paymentStatus !== "PENDING";
  const cancelled = status === "CANCELLED";
  const cancellationConflict = cancelled && (unsupportedPayment || paymentStatus === "PAID" ||
    [codCollected, courierWithheld, payoutReceived].some(amount => amount?.gt(0)));
  const review: string[] = [];
  if (status === "DELIVERED" && codCollected !== null && !codCollected.eq(total)) {
    const difference = codCollected.minus(total);
    review.push(`Collection ${difference.isNegative() ? "shortfall" : "overage"} · ${money(difference.abs())}`);
  }
  if ((status === "RETURNED" || status === "RETURN_IN_TRANSIT") && codCollected?.gt(0)) {
    review.push(`Customer collection on returned parcel · ${money(codCollected)}`);
  }
  if (cancellationConflict) review.push("Cancelled order has conflicting payment or settlement records.");
  if (unsupportedPayment) review.push(`Recorded payment status ${paymentStatus.toLowerCase()} needs supporting COD records.`);
  if (withheldExceedsCollection && netCollection) review.push(`Withheld fee exceeds collection by ${money(netCollection.abs())}`);
  if (withheldExceedsCost && billedPortion) review.push(`Withheld fee exceeds carrier cost by ${money(billedPortion.abs())}`);

  const unpaidCancellation = cancelled && !cancellationConflict;
  const invalidWithholding = Boolean(withheldExceedsCollection || withheldExceedsCost);
  const settlement: CodSettlementStatus = unpaidCancellation ? "No remittance due"
    : cancellationConflict || invalidWithholding ? "Needs review"
    : remittanceStatus(balance, payoutReceived);

  return {
    collection: unpaidCancellation ? "Cancelled unpaid" : collection,
    settlement,
    remittance,
    balance,
    separatelyBilled: withheldExceedsCost ? null : billedPortion,
    review,
    invalidWithholding,
    unpaidCancellation,
    editable: settlementStatuses.includes(status),
  };
}
