ALTER TABLE "Order" ADD COLUMN "deliveryArea" TEXT, ADD COLUMN "actualDeliveryCost" DECIMAL(10,2);
CREATE TABLE "DeliverySettings" (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  nationwide BOOLEAN NOT NULL DEFAULT false,
  revision INTEGER NOT NULL DEFAULT 0
);
INSERT INTO "DeliverySettings" (id) VALUES (1);
CREATE TABLE "DeliveryZone" (
  id TEXT PRIMARY KEY,
  province TEXT NOT NULL,
  city TEXT NOT NULL,
  area TEXT NOT NULL,
  "feePaisa" INTEGER NOT NULL CHECK ("feePaisa" >= 0),
  enabled BOOLEAN NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX "DeliveryZone_province_city_area_key" ON "DeliveryZone"(province, city, area);
