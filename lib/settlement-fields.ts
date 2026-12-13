export const settlementFields = ["codCollected", "actualDeliveryCost", "courierWithheld", "payoutReceived"] as const;
export type SettlementField = typeof settlementFields[number];
export const settlementLabels = {
  codCollected: "Actual amount collected",
  actualDeliveryCost: "Total actual courier charge",
  courierWithheld: "Fee withheld from payout",
  payoutReceived: "Total received so far",
};
