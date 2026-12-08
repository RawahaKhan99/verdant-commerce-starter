CREATE TYPE "StockMovementReason" AS ENUM (
    'ORDER_DEDUCTION', 'CANCELLATION_RESTORATION', 'ADMIN_RESTOCK', 'COUNT_CORRECTION', 'OPENING_STOCK'
);

CREATE TABLE "StockMovement" (
    "id" BIGSERIAL NOT NULL,
    "productId" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "quantityChange" BIGINT NOT NULL,
    "quantityBefore" INTEGER NOT NULL,
    "quantityAfter" INTEGER NOT NULL,
    "reason" "StockMovementReason" NOT NULL,
    "orderId" TEXT,
    "orderNumber" TEXT,
    "adminId" TEXT,
    "adminName" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "StockMovement_quantity_check" CHECK (
        "quantityChange" <> 0 AND "quantityChange" = "quantityAfter"::BIGINT - "quantityBefore"::BIGINT
    ),
    CONSTRAINT "StockMovement_attribution_check" CHECK (
        ("orderId" IS NULL) = ("orderNumber" IS NULL)
        AND ("adminId" IS NULL) = ("adminName" IS NULL)
        AND ("orderId" IS NOT NULL) = ("reason" IN ('ORDER_DEDUCTION', 'CANCELLATION_RESTORATION'))
        AND ("adminId" IS NOT NULL OR "reason" IN ('ORDER_DEDUCTION', 'OPENING_STOCK'))
    )
);

CREATE INDEX "StockMovement_productId_id_idx" ON "StockMovement"("productId", "id" DESC);

CREATE FUNCTION reject_stock_movement_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Stock movement history is append-only' USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER stock_movement_append_only
BEFORE UPDATE OR DELETE OR TRUNCATE ON "StockMovement"
FOR EACH STATEMENT EXECUTE FUNCTION reject_stock_movement_mutation();
