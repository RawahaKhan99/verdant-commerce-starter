BEGIN;
ALTER TYPE "OrderStatus" ADD VALUE 'ATTEMPT_FAILED';
ALTER TYPE "OrderStatus" ADD VALUE 'REDELIVERY_SCHEDULED';
ALTER TYPE "OrderStatus" ADD VALUE 'RETURN_IN_TRANSIT';
ALTER TYPE "OrderStatus" ADD VALUE 'RETURNED';
ALTER TYPE "StockMovementReason" ADD VALUE 'RETURN_RESTORATION';
ALTER TABLE "Order" ADD COLUMN "deliveryRevision" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "trackingUrl" VARCHAR(2048);
ALTER TABLE "OrderStatusHistory" ADD COLUMN "deliveryRevision" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "attemptReason" VARCHAR(240), ADD COLUMN "redeliveryDate" VARCHAR(10),
    ADD COLUMN "restocked" BOOLEAN;
CREATE UNIQUE INDEX "OrderStatusHistory_orderId_fromStatus_deliveryRevision_key"
    ON "OrderStatusHistory" ("orderId", "fromStatus", "deliveryRevision");
DROP INDEX "OrderStatusHistory_orderId_fromStatus_key";
-- Compare the label as text so the new enum value can be added in this transaction.
ALTER TABLE "StockMovement" DROP CONSTRAINT "StockMovement_attribution_check",
    ADD CONSTRAINT "StockMovement_attribution_check" CHECK (
        ("orderId" IS NULL) = ("orderNumber" IS NULL)
        AND ("adminId" IS NULL) = ("adminName" IS NULL)
        AND ("orderId" IS NOT NULL) = ("reason"::text IN ('ORDER_DEDUCTION', 'CANCELLATION_RESTORATION', 'RETURN_RESTORATION'))
        AND ("adminId" IS NOT NULL OR "reason" IN ('ORDER_DEDUCTION', 'OPENING_STOCK'))
    );
CREATE INDEX "StockMovement_orderId_reason_idx" ON "StockMovement" ("orderId", "reason");
COMMIT;
