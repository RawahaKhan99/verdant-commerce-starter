import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getAdminIdentity } from "@/lib/admin-auth";
import { isAdminMutationOriginAllowed } from "@/lib/admin-mutation-origin";
import { maxStockQuantity, type InventoryCount } from "@/lib/inventory";
import { prisma } from "@/lib/prisma";
import { stockMovement, type StockMovementProduct } from "@/lib/stock-movement";

export const runtime = "nodejs";

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!isAdminMutationOriginAllowed(request)) {
    return errorResponse("Send stock changes from the admin dashboard.", 403);
  }

  try {
    const admin = await getAdminIdentity();
    if (admin.access !== "authorized") {
      return errorResponse("An active administrator account is required.", admin.access === "unauthenticated" ? 401 : 403);
    }

    const { id } = await params;
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id)) return errorResponse("Invalid product ID.", 400);
    if (request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/json") {
      return errorResponse("Send the stock change as JSON.", 400);
    }
    const body: unknown = await request.json().catch(() => null);
    if (typeof body !== "object" || body === null || !("action" in body) ||
      (body.action !== "restock" && body.action !== "correct") || !("quantity" in body)) {
      return errorResponse("Choose a valid stock action and enter a quantity.", 400);
    }
    const { action, quantity } = body;
    const minimum = action === "restock" ? 1 : 0;
    if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < minimum || quantity > maxStockQuantity) {
      return errorResponse(`Enter a whole number from ${minimum} to ${maxStockQuantity.toLocaleString("en-PK")}.`, 400);
    }
    const version = "version" in body ? body.version : undefined;
    if (action === "correct" && (typeof version !== "string" || !/^\d{1,10}$/.test(version))) {
      return errorResponse("Reload the current count before making a correction.", 400);
    }

    const actor = { adminId: admin.adminId, adminName: admin.adminName };
    const updated = await prisma.$transaction(async (tx) => {
      const select = { id: true, name: true, stockQuantity: true, slug: true } as const;
      if (action === "restock") {
        const [product] = await tx.product.updateManyAndReturn({
          where: { id, isArchived: false, stockQuantity: { gte: 0, lte: maxStockQuantity - quantity } },
          data: { stockQuantity: { increment: quantity } },
          select,
        });
        if (product) {
          await tx.stockMovement.create({
            data: stockMovement(product, product.stockQuantity - quantity, "ADMIN_RESTOCK", actor),
          });
        }
        return product;
      }

      // The version guard is checked while taking the lock, which stays held through the correction.
      const [current] = await tx.$queryRaw<(StockMovementProduct & { slug: string })[]>`
        SELECT id, name, slug, "stockQuantity" FROM "Product"
        WHERE id = ${id} AND NOT "isArchived" AND xmin::text = ${version}
        FOR UPDATE
      `;
      if (!current || current.stockQuantity === quantity) return current;

      const product = await tx.product.update({ where: { id }, data: { stockQuantity: quantity }, select });
      await tx.stockMovement.create({ data: stockMovement(product, current.stockQuantity, "COUNT_CORRECTION", actor) });
      return product;
    }, { isolationLevel: "ReadCommitted" });

    if (!updated) {
      const [current] = await prisma.$queryRaw<(InventoryCount & { isArchived: boolean })[]>`
        SELECT "stockQuantity", "isArchived", xmin::text AS version FROM "Product" WHERE id = ${id}
      `;
      if (!current) return errorResponse("Product not found.", 404);
      if (current.isArchived) return errorResponse("Archived products are unavailable for inventory changes.", 409);
      if (action === "restock") {
        return errorResponse(`Cannot add that quantity. The current count is ${current.stockQuantity.toLocaleString("en-PK")}.`, 409);
      }
      return NextResponse.json({
        error: "The stock count changed. Review the current count before trying again.",
        current: { stockQuantity: current.stockQuantity, version: current.version },
      }, { status: 409 });
    }

    revalidatePath("/admin/inventory");
    revalidatePath("/admin/dashboard/products");
    revalidatePath("/products");
    revalidatePath(`/products/${encodeURIComponent(updated.slug)}`);
    revalidatePath("/");
    return NextResponse.json({ stockQuantity: updated.stockQuantity });
  } catch {
    console.error("Failed to update inventory.");
    return errorResponse("Unable to update stock. Refresh inventory before trying again.", 500);
  }
}
