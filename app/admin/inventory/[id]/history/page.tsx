import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import type { StockMovementReason } from "@/app/generated/prisma/enums";
import { orderDateFormat } from "@/components/order-presentation";
import { isActiveAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Stock History" };
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const pageSize = 20;
const button = "inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium hover:bg-gray-50 focus-visible:outline-green-800";
const reasonLabels: Record<StockMovementReason, string> = {
  ORDER_DEDUCTION: "Order deduction",
  CANCELLATION_RESTORATION: "Cancellation restoration",
  ADMIN_RESTOCK: "Admin restock",
  COUNT_CORRECTION: "Count correction",
  OPENING_STOCK: "Opening stock",
};
const quantity = new Intl.NumberFormat("en-PK");
const change = new Intl.NumberFormat("en-PK", { signDisplay: "always" });

async function getHistory(productId: string, page: number) {
  return prisma.$transaction(async (tx) => {
    const product = await tx.product.findUnique({
      where: { id: productId },
      select: { name: true, isArchived: true },
    });
    const where = { productId };
    const count = await tx.stockMovement.count({ where });
    const pageCount = Math.max(1, Math.ceil(count / pageSize));
    const currentPage = Math.min(page, pageCount);
    // Each movement is inserted while the product lock is held, so IDs follow its stock changes.
    const movements = count > 0 ? await tx.stockMovement.findMany({
      where,
      orderBy: { id: "desc" },
      skip: (currentPage - 1) * pageSize,
      take: pageSize,
    }) : [];
    const archivedName = !product && count > 0
      ? (await tx.stockMovement.findFirst({ where, orderBy: { id: "desc" }, select: { productName: true } }))?.productName
      : undefined;
    const orderIds = movements.flatMap(movement => movement.orderId ? [movement.orderId] : []);
    const orders = orderIds.length ? await tx.order.findMany({
      where: { id: { in: orderIds } },
      select: { id: true, orderNumber: true },
    }) : [];
    const existingOrders = new Map(orders.map(order => [order.id, order.orderNumber]));
    return { product, archivedName, movements, currentPage, pageCount, existingOrders };
  }, { isolationLevel: "RepeatableRead" });
}

export default async function StockHistoryPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  if (!(await isActiveAdmin())) redirect("/admin/login");
  const { id } = await params;
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id)) notFound();
  const { page } = await searchParams;
  const requestedPage = typeof page === "string" && /^[1-9]\d{0,8}$/.test(page) ? Number(page) : 1;
  const history = await getHistory(id, requestedPage).catch(() => {
    console.error("Failed to load stock movement history.");
    return null;
  });
  if (history && !history.product && history.archivedName === undefined) notFound();
  const href = `/admin/inventory/${encodeURIComponent(id)}/history`;
  const fromProducts = history && (!history.product || history.product.isArchived);

  return (
    <main className="min-h-screen bg-[#f4f7f2] text-gray-800">
      <header className="border-b bg-white px-4 py-5 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <p className="text-xl font-bold text-green-800">Verdant Commerce</p>
          <Link href={fromProducts ? "/admin/dashboard/products" : "/admin/inventory"} className={button}>
            <ArrowLeft size={16} aria-hidden="true" /> {fromProducts ? "Back to Products" : "Back to Inventory"}
          </Link>
        </div>
      </header>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <h1 className="break-words text-2xl font-bold">Stock history</h1>
        {history ? (
          <>
            <p className="mb-5 mt-1 break-words text-gray-600">
              {history.product?.name ?? history.archivedName}
              {history.product?.isArchived && " · Archived"}
              {!history.product && " · Deleted"}
            </p>
            <section className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm sm:p-6" aria-label="Stock movements">
              {history.movements.length ? (
                <div className="overflow-x-auto focus-visible:outline-green-800" role="region" aria-label="Stock history table" tabIndex={0}>
                  <table className="w-full text-left text-sm">
                    <thead className="bg-gray-50">
                      <tr>{["Date (PKT)", "Reason", "Change", "Before", "After", "Order or actor"].map(label => (
                        <th key={label} scope="col" className="px-3 py-3 font-semibold">{label}</th>
                      ))}</tr>
                    </thead>
                    <tbody className="divide-y">
                      {history.movements.map(movement => (
                        <tr key={movement.id.toString()}>
                          <td className="whitespace-nowrap px-3 py-3"><time dateTime={movement.createdAt.toISOString()}>{orderDateFormat.format(movement.createdAt)}</time></td>
                          <td className="px-3 py-3">{reasonLabels[movement.reason]}</td>
                          <td className="px-3 py-3 font-semibold tabular-nums">{change.format(movement.quantityChange)}</td>
                          <td className="px-3 py-3 tabular-nums">{quantity.format(movement.quantityBefore)}</td>
                          <td className="px-3 py-3 tabular-nums">{quantity.format(movement.quantityAfter)}</td>
                          <td className="px-3 py-3">
                            {movement.orderId && (
                              history.existingOrders.get(movement.orderId) === movement.orderNumber
                                ? <Link prefetch={false} className="font-medium text-green-800 underline" href={`/admin/dashboard/orders/${encodeURIComponent(movement.orderId)}`}>{movement.orderNumber}</Link>
                                : <span>{movement.orderNumber}</span>
                            )}
                            {movement.adminName && <span className="block">{movement.adminName}</span>}
                            {!movement.orderId && !movement.adminId && "Product seed"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="rounded-lg bg-gray-50 p-4 text-sm text-gray-600">No stock movements have been recorded for this product.</p>}
              {history.pageCount > 1 && (
                <nav aria-label="Stock history pages" className="mt-4 flex flex-wrap items-center gap-3 text-sm">
                  {history.currentPage > 1 && <Link href={`${href}?page=${history.currentPage - 1}`} className={button}>Previous</Link>}
                  <span>Page {history.currentPage} of {history.pageCount}</span>
                  {history.currentPage < history.pageCount && <Link href={`${href}?page=${history.currentPage + 1}`} className={button}>Next</Link>}
                </nav>
              )}
            </section>
          </>
        ) : <p role="alert" className="mt-5 rounded-xl border bg-white p-5 text-red-800">Unable to load stock history. Reload the page to try again.</p>}
      </div>
    </main>
  );
}
