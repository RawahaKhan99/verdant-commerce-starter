BEGIN;

CREATE TYPE "OrderCancellationReason" AS ENUM (
    'CUSTOMER_REQUEST',
    'CUSTOMER_UNAVAILABLE',
    'INCORRECT_INFORMATION',
    'DUPLICATE_ORDER',
    'UNABLE_TO_FULFILL',
    'OTHER'
);

ALTER TABLE "OrderStatusHistory"
    ADD COLUMN "cancellationReason" "OrderCancellationReason",
    ADD COLUMN "cancellationNote" VARCHAR(240);

COMMIT;
