import type { Prisma } from "@/app/generated/prisma/client";
import type { StockMovementReason } from "@/app/generated/prisma/enums";

export type StockMovementProduct = { id: string; name: string; stockQuantity: number };

type StockMovementAttribution = {
  orderId?: string;
  orderNumber?: string;
  adminId?: string;
  adminName?: string;
};

export function stockMovement(
  product: StockMovementProduct,
  quantityBefore: number,
  reason: StockMovementReason,
  attribution: StockMovementAttribution = {},
): Prisma.StockMovementCreateManyInput {
  return {
    productId: product.id,
    productName: product.name,
    quantityChange: BigInt(product.stockQuantity - quantityBefore),
    quantityBefore,
    quantityAfter: product.stockQuantity,
    reason,
    ...attribution,
  };
}
