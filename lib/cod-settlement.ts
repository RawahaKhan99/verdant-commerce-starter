import { Prisma } from "@/app/generated/prisma/client";
import type { OrderStatus } from "@/app/generated/prisma/enums";
import { settlementFields, settlementLabels, type SettlementField } from "./settlement-fields";
import { formatPrice } from "./format-price";

export const settlementStatuses: OrderStatus[] = [
  "SHIPPED", "ATTEMPT_FAILED", "REDELIVERY_SCHEDULED", "RETURN_IN_TRANSIT", "RETURNED", "DELIVERED",
];
export const settlementScope = { paymentMethod: "COD", currency: "PKR", status: { in: settlementStatuses } } as const;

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

export function reconcile(status: OrderStatus, expected: Prisma.Decimal, amounts: SettlementAmounts) {
  const { codCollected, courierWithheld, payoutReceived } = amounts;
  const missing = settlementFields.filter(field => amounts[field] === null);
  const remittance = codCollected && courierWithheld ? codCollected.minus(courierWithheld) : null;
  const review: string[] = [];
  if (status === "DELIVERED" && codCollected && !codCollected.eq(expected)) {
    const difference = codCollected.minus(expected);
    review.push(`Collection ${difference.isNegative() ? "shortfall" : "overage"} · ${money(difference.abs())}`);
  }
  if (status === "RETURNED" && codCollected?.gt(0)) review.push(`Customer collection on returned parcel · ${money(codCollected)}`);
  if (remittance?.lt(0)) review.push(`Withheld fee exceeds collection by ${money(remittance.abs())}`);
  const balance = remittance && remittance.gte(0) && payoutReceived ? remittance.minus(payoutReceived) : null;
  if (balance?.lt(0)) review.push(`Payout exceeds expected remittance by ${money(balance.abs())}`);
  let payout: string | undefined;
  if (balance?.gt(0)) payout = `${payoutReceived?.isZero() ? "Payout outstanding" : "Partial payout"} · ${money(balance)} due`;
  else if (balance?.isZero()) payout = remittance?.isZero() ? "No payout due" : "Payout matches";
  let summary = "Amounts match";
  if (review.length) summary = "Needs review";
  else if (balance?.gt(0)) summary = "Payout due";
  else if (missing.length) summary = "Figures missing";
  else if (status !== "RETURNED" && status !== "DELIVERED") summary = "Awaiting delivery outcome";
  return { review, payout, summary, missing, remittance };
}
