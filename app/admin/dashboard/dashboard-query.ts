import { prisma } from "@/lib/prisma";

async function readMetric<T>(name: string, query: Promise<T>) {
  try {
    return await query;
  } catch {
    console.error(`Unable to load dashboard ${name}.`);
    return null;
  }
}

export async function getDashboardMetrics() {
  const products = await readMetric("product count", prisma.product.count({ where: { isArchived: false } }));
  // Both order KPIs come from the same snapshot, even while new orders are being placed.
  const orders = await readMetric("order counts", prisma.order.groupBy({ by: ["status"], _count: { _all: true } }));
  // No payment event is timestamped. Even a much older order could have been paid this week.
  const paid = await readMetric("collection records", prisma.order.count({
    where: { paymentStatus: "PAID", status: { not: "CANCELLED" }, currency: "PKR", total: { not: 0 } },
    take: 1,
  }));
  return {
    products,
    totalOrders: orders?.reduce((sum, group) => sum + group._count._all, 0) ?? null,
    pendingOrders: orders === null ? null : orders.find(group => group.status === "PENDING")?._count._all ?? 0,
    hasUndatedSales: paid === null ? null : paid > 0,
  };
}
