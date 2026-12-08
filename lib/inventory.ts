export const lowStockThreshold = 5;
export const maxStockQuantity = 2_147_483_647;

export function stockStatus(quantity: number) {
  if (quantity === 0) return "Out of stock";
  return quantity <= lowStockThreshold ? "Low stock" : "In stock";
}

export type InventoryCount = {
  stockQuantity: number;
  version: string;
};

export type InventoryProduct = InventoryCount & {
  id: string;
  name: string;
  category: string;
};
