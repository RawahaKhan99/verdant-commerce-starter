import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isActiveAdmin } from "@/lib/admin-auth";
import { isValidOrderId } from "@/lib/order-status";
import { orderDateFormat, StatusBadge } from "@/components/order-presentation";
import { formatPrice } from "@/lib/format-price";
import { getContactHistory, readCustomerQuery, type SearchParams } from "../customer-query";
import { card, cell, link, groupingNote, CustomerError, CustomerPagination } from "../customer-ui";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const metadata: Metadata = { title: "Checkout Contact History", referrer: "no-referrer", robots: { index: false, follow: false } };

export default async function ContactHistory({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<SearchParams>;
}) {
  const active = await isActiveAdmin().catch(() => null);
  if (active === false) redirect("/admin/login");
  const { id } = await params;
  let history: Awaited<ReturnType<typeof getContactHistory>> | undefined;
  if (active) {
    if (!isValidOrderId(id)) notFound();
    history = await getContactHistory(id, readCustomerQuery(await searchParams).page).catch(() => {
      console.error("Failed to load admin checkout contact history.");
      return undefined;
    });
    if (history === null) notFound();
  }
  return <main className="mx-auto max-w-7xl space-y-5 px-4 py-8 text-gray-800 sm:px-6">
    <Link prefetch={false} href="/admin/customers" className={link}>Back to Customers</Link>
    <h1 className="text-2xl font-bold">Checkout contact order history</h1>
    <p className="text-sm text-gray-600">{groupingNote}</p>
    {history ? <>
      <dl className={`${card} grid gap-4 sm:grid-cols-3 [overflow-wrap:anywhere]`}>
        {[ ["Latest contact name", history.contact.customerName], ["Phone", history.contact.customerPhone], ["Latest email", history.contact.customerEmail || "Not provided"] ].map(([label, value]) => <div key={label}><dt className="text-sm text-gray-600">{label}</dt><dd className="mt-1 font-medium">{value}</dd></div>)}
      </dl>
      <section aria-label="Contact orders" className="rounded-xl border border-gray-100 bg-white shadow-sm">
        <p className="p-4 text-sm">Showing {history.offset + 1}–{history.offset + history.orders.length} of {history.count} orders. Open an order for its saved contact and delivery details.</p>
        <div role="region" aria-label="Scrollable contact order history" tabIndex={0} className="overflow-x-auto focus-visible:outline-green-800">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="bg-gray-50"><tr>{["Order number", "Date (PKT)", "Status", "Total"].map(title => <th scope="col" className={cell} key={title}>{title}</th>)}</tr></thead>
            <tbody className="divide-y divide-gray-100">{history.orders.map(order => <tr key={order.id} className="hover:bg-gray-50">
              <th scope="row" className={cell}><Link prefetch={false} className={link} href={`/admin/dashboard/orders/${encodeURIComponent(order.id)}`}>{order.orderNumber}</Link></th>
              <td className={cell}><time dateTime={order.createdAt.toISOString()}>{orderDateFormat.format(order.createdAt)}</time></td>
              <td className={cell}><StatusBadge kind="order" status={order.status} /></td><td className={cell}>{formatPrice(order.total.toNumber(), 2, order.currency)}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <CustomerPagination {...history} id={id} />
      </section>
    </> : <CustomerError />}
  </main>;
}
