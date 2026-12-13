import "server-only";
import type { Prisma } from "@/app/generated/prisma/client";

export const normalize = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();

export function parseRate(value: string) {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(value)) return null;
  const [rupees, fraction = ""] = value.split(".");
  return Number(rupees) * 100 + Number(fraction.padEnd(2, "0"));
}

export async function availableZones(db: Prisma.TransactionClient) {
  const settings = await db.deliverySettings.findUniqueOrThrow({ where: { id: 1 } });
  return db.deliveryZone.findMany({
    where: {
      enabled: true,
      ...(settings.nationwide ? {} : { city: "karachi", province: "sindh" }),
    },
    select: { id: true, province: true, city: true, area: true, feePaisa: true },
    orderBy: [{ city: "asc" }, { area: "asc" }],
  });
}

export async function calculateDelivery(db: Prisma.TransactionClient, city: string, province: string, area: string) {
  const destination = { province: normalize(province), city: normalize(city), area: normalize(area) };
  if (Object.values(destination).some(value => !validLocation(value))) return null;
  // Writers lock settings before changing any rate. Under ReadCommitted the next
  // indexed lookup sees the committed rate and holds it stable through checkout.
  const [settings] = await db.$queryRaw<{ nationwide: boolean }[]>`
    SELECT nationwide FROM "DeliverySettings" WHERE id = 1 FOR SHARE
  `;
  if (!settings || (!settings.nationwide && (destination.city !== "karachi" || destination.province !== "sindh"))) return null;
  return db.deliveryZone.findUnique({
    where: { province_city_area: destination, enabled: true },
    select: { area: true, feePaisa: true },
  });
}

export function validLocation(value: string) {
  return value.length > 0 && value.length <= 100 && !/[\p{Cc}\p{Cs}]/u.test(value);
}
