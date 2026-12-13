BEGIN;
ALTER TABLE "Order" ADD COLUMN "codCollected" DECIMAL(10,2),
    ADD COLUMN "courierWithheld" DECIMAL(10,2),
    ADD COLUMN "payoutReceived" DECIMAL(10,2),
    ADD COLUMN "settlementRevision" INTEGER NOT NULL DEFAULT 0,
    ADD CONSTRAINT "Order_settlement_amounts_check" CHECK (
      "codCollected" >= 0 AND "courierWithheld" >= 0 AND "payoutReceived" >= 0
      AND "courierWithheld" <= "actualDeliveryCost"
    );

CREATE TABLE "SettlementChange" (
    "orderId" TEXT NOT NULL REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "revision" INTEGER NOT NULL,
    "adminId" TEXT NOT NULL REFERENCES "Admin"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "before" JSONB NOT NULL,
    "after" JSONB NOT NULL,
    PRIMARY KEY ("orderId", "revision")
);
COMMIT;
