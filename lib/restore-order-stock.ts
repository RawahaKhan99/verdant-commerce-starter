import type { Prisma } from "@/app/generated/prisma/client";
import { stockMovement } from "./stock-movement";

const maxStock = 2_147_483_647;
export class InventoryRestorationError extends Error {}

export async function restoreStock(tx: Prisma.TransactionClient, reason: "CANCELLATION_RESTORATION" | "RETURN_RESTORATION", attribution: {
  orderId: string;
  orderNumber: string;
  adminId: string;
  adminName: string;
}) {
  const items = await tx.orderItem.findMany({
    where: { orderId: attribution.orderId },
    select: { productId: true, quantity: true },
  });
  if (items.length === 0) throw new InventoryRestorationError();

  const quantities = new Map<string, number>();
  let restoredUnits = 0;
  for (const item of items) {
    const quantity = (quantities.get(item.productId) ?? 0) + item.quantity;
    if (!Number.isInteger(item.quantity) || item.quantity <= 0 || quantity > maxStock) {
      throw new InventoryRestorationError();
    }
    quantities.set(item.productId, quantity);
    restoredUnits += item.quantity;
  }

  // Checkout acquires these same product locks in product ID order.
  const productSlugs: string[] = [];
  const movements: Prisma.StockMovementCreateManyInput[] = [];
  for (const [productId, quantity] of [...quantities].sort(([a], [b]) => a.localeCompare(b))) {
    const [product] = await tx.product.updateManyAndReturn({
      where: { id: productId, stockQuantity: { gte: 0, lte: maxStock - quantity } },
      data: { stockQuantity: { increment: quantity } },
      select: { id: true, name: true, slug: true, stockQuantity: true },
    });
    if (!product) throw new InventoryRestorationError();
    productSlugs.push(product.slug);
    movements.push(stockMovement(product, product.stockQuantity - quantity, reason, attribution));
  }
  await tx.stockMovement.createMany({ data: movements });
  return { restoredUnits, productSlugs };
}
