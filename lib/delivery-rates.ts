import type { Prisma } from "@/app/generated/prisma/client";

export const normalize = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();

export function parseRate(value: string) {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(value)) return null;
  return Math.round(Number(value) * 100);
}

export async function availableZones(db: Prisma.TransactionClient) {
  const settings = await db.deliverySettings.findUniqueOrThrow({ where: { id: 1 } });
  return db.deliveryZone.findMany({
    where: {
      enabled: true,
      ...(settings.nationwide ? {} : { city: "karachi", province: "sindh" }),
    },
    orderBy: [{ city: "asc" }, { area: "asc" }],
  });
}

export async function calculateDelivery(db: Prisma.TransactionClient, city: string, province: string, area: string) {
  const zones = await availableZones(db);
  return zones.find(zone => zone.city === normalize(city) && zone.province === normalize(province)
    && zone.area === normalize(area)) ?? null;
}
