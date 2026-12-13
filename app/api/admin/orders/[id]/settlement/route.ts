import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getAdminIdentity } from "@/lib/admin-auth";
import { readSettlement, settlementScope, settlementSelect, settlementSnapshot } from "@/lib/cod-settlement";
import { settlementFields } from "@/lib/settlement-fields";
import { isValidOrderId } from "@/lib/order-status";
import { prisma } from "@/lib/prisma";
import { isOrderMutationOriginAllowed, orderMutationError } from "../../mutation";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!isOrderMutationOriginAllowed(request)) return orderMutationError("Send settlement updates from the admin dashboard.", 403);
  try {
    const admin = await getAdminIdentity();
    if (admin.access !== "authorized") return orderMutationError("An active administrator account is required.", admin.access === "unauthenticated" ? 401 : 403);
    const { id } = await params;
    if (!isValidOrderId(id)) return orderMutationError("Invalid order ID.", 400);
    if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return orderMutationError("Send JSON amounts.", 400);
    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body) || !("revision" in body) ||
        typeof body.revision !== "number" || !Number.isSafeInteger(body.revision) || body.revision < 0 ||
        body.revision >= 2147483647 || Object.keys(body).some(key => !["revision", ...settlementFields].includes(key))) {
      return orderMutationError("Provide the settlement figures and their saved revision.", 400);
    }
    const { revision } = body;
    const parsed = readSettlement({ ...body });
    if (parsed.error !== undefined) return orderMutationError(parsed.error, 400);
    const after = settlementSnapshot(parsed.amounts);
    const saved = await prisma.$transaction(async tx => {
      const order = await tx.order.findFirst({ where: { id, ...settlementScope }, select: { ...settlementSelect, settlementRevision: true } });
      if (!order || order.settlementRevision !== revision) return false;
      const before = settlementSnapshot(order);
      if (settlementFields.every(field => before[field] === after[field])) return true;
      const result = await tx.order.updateMany({
        where: { id, ...settlementScope, settlementRevision: revision },
        data: { ...parsed.amounts, settlementRevision: { increment: 1 } },
      });
      if (!result.count) return false;
      await tx.settlementChange.create({ data: { orderId: id, adminId: admin.adminId, revision: revision + 1, before, after } });
      return true;
    });
    if (!saved) return orderMutationError("Refresh the order to review its latest settlement and delivery details.", 409);
    revalidatePath(`/admin/dashboard/orders/${id}`);
    return NextResponse.json({ saved: true });
  } catch {
    console.error("Failed to save COD settlement.");
    return orderMutationError("Unable to save settlement. Refresh the order before retrying.", 500);
  }
}
