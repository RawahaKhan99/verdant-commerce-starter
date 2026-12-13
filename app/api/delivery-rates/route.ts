import { prisma } from "@/lib/prisma";
import { availableZones } from "@/lib/delivery-rates";

export const dynamic = "force-dynamic";

export async function GET() {
  const zones = await prisma.$transaction(tx => availableZones(tx), { isolationLevel: "RepeatableRead" });
  return Response.json(zones, { headers: { "Cache-Control": "no-store" } });
}
