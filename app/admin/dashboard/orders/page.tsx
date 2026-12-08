import type { Metadata } from "next";
import { ArrowLeft, ClipboardList, Clock, Package } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isActiveAdmin } from "@/lib/admin-auth";
import OrderFilters from "./order-filters";
import { getOrderListing, ordersHref, readOrderQuery, type OrderListing, type OrderSearchParams } from "./order-query";
import OrderTable from "./order-table";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Manage Orders",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<OrderSearchParams> }) {
  const criteria = readOrderQuery(await searchParams);
  let activeAdmin: boolean | undefined;
  let listing: OrderListing | undefined;

  try {
    activeAdmin = await isActiveAdmin();
    if (activeAdmin) listing = await getOrderListing(criteria);
  } catch {
    console.error("Failed to load admin orders.");
  }

  if (activeAdmin === false) redirect("/admin/login");

  const cards = listing ? [
    { label: "Total orders", value: listing.summary.total, icon: ClipboardList, description: "All orders" },
    { label: "Pending orders", value: listing.summary.pending, icon: Clock, description: "Awaiting confirmation" },
    { label: "Orders requiring attention", value: listing.summary.attention, icon: Package, description: "Pending, Confirmed, or Processing" },
  ] : [];

  return (
    <main className="min-h-screen bg-[#f4f7f2]">
      <header className="border-b bg-white px-4 py-5 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-green-800">Verdant Commerce</h1>
            <p className="text-sm text-gray-600">Order Management</p>
          </div>
          <Link
            href="/admin/dashboard"
            className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Dashboard
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10" aria-labelledby="orders-heading">
        <h2 id="orders-heading" className="mb-6 text-2xl font-bold text-gray-800">Orders</h2>

        {listing ? (
          <div className="space-y-6">
            <dl aria-label="Order summary" className="grid gap-4 sm:grid-cols-3 sm:gap-5">
              {cards.map(({ label, value, icon: Icon, description }) => (
                <div key={label} className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm sm:p-5">
                  <dt className="flex items-center gap-2 text-sm font-medium text-gray-600">
                    <Icon size={18} className="shrink-0" aria-hidden="true" />
                    {label}
                  </dt>
                  <dd className="mt-2 text-2xl font-bold tabular-nums text-green-800">{value.toLocaleString("en-PK")}</dd>
                  <dd className="mt-1 text-xs text-gray-600">{description}</dd>
                </div>
              ))}
            </dl>
            <OrderFilters key={ordersHref({ ...criteria, page: 1 })} criteria={criteria} />
            <OrderTable listing={listing} criteria={criteria} />
          </div>
        ) : (
          <p role="alert" className="rounded-xl border border-gray-100 bg-white px-6 py-8 text-center text-sm text-red-700 shadow-sm">
            Unable to load orders. Please reload the page to try again.
          </p>
        )}
      </section>
    </main>
  );
}
