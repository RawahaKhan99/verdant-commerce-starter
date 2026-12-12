import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isActiveAdmin } from "@/lib/admin-auth";
import { orderDateFormat } from "@/components/order-presentation";
import { customersHref, getCustomerListing, readCustomerQuery, type SearchParams } from "./customer-query";
import { card, cell, link, groupingNote, CustomerError, CustomerPagination } from "./customer-ui";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const metadata: Metadata = { title: "Customers", referrer: "no-referrer", robots: { index: false, follow: false } };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const active = await isActiveAdmin().catch(() => null);
  if (active === false) redirect("/admin/login");
  const criteria = readCustomerQuery(await searchParams);
  const listing = active ? await getCustomerListing(criteria).catch(() => {
    console.error("Failed to load admin checkout contacts.");
    return null;
  }) : null;

  return <main className="mx-auto max-w-7xl space-y-5 px-4 py-8 text-gray-800 sm:px-6">
    <h1 className="text-2xl font-bold">Customers</h1>
    <p className="text-sm text-gray-600">{groupingNote}</p>
    {listing ? <>
      <form action="/admin/customers" className={`${card} flex flex-wrap items-end gap-3`}>
        <div className="min-w-0 flex-1"><label htmlFor="contact-search" className="mb-2 block text-sm font-medium">Search latest name, phone or email</label>
          <input key={criteria.query} id="contact-search" name="q" maxLength={120} defaultValue={criteria.query} className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:outline-green-800" />
        </div>
        <button className="rounded-lg bg-green-800 px-4 py-2 font-medium text-white focus-visible:outline-green-800">Search</button>
        <Link href="/admin/customers" prefetch={false} className={link}>Clear search</Link>
      </form>
      {listing.rows.length ? <section className="rounded-xl border border-gray-100 bg-white shadow-sm" aria-label="Checkout contacts">
        <p className="p-4 text-sm">Showing {listing.offset + 1}–{listing.offset + listing.rows.length} of {listing.count} checkout contacts</p>
        <div role="region" aria-label="Scrollable customer directory" tabIndex={0} className="overflow-x-auto focus-visible:outline-green-800">
          <table className="w-full min-w-[48rem] text-left text-sm">
            <thead className="bg-gray-50"><tr>{["Latest contact name", "Phone", "Email", "Orders", "Most recent order (PKT)"].map(title => <th key={title} scope="col" className={cell}>{title}</th>)}</tr></thead>
            <tbody className="divide-y divide-gray-100">{listing.rows.map(contact => <tr key={contact.id} className="hover:bg-gray-50">
              <th scope="row" className={cell}><Link className={link} prefetch={false} href={customersHref("", 1, contact.id)}>{contact.customerName}</Link></th>
              <td className={cell}>{contact.customerPhone}</td><td className={cell}>{contact.customerEmail || "Not provided"}</td>
              <td className={cell}>{contact.orderCount.toString()}</td>
              <td className={cell}><time dateTime={contact.createdAt.toISOString()}>{orderDateFormat.format(contact.createdAt)}</time></td>
            </tr>)}</tbody>
          </table>
        </div>
        <CustomerPagination {...listing} query={criteria.query} />
      </section> : <section className={`${card} text-center`}><h2 className="font-semibold">{listing.total ? "No matching checkout contacts" : "No checkout contacts yet"}</h2>
        <p className="mt-2 text-sm text-gray-600">{listing.total ? "Try a different name, phone or email, or clear the search." : "Orders with a recorded phone will appear here. Legacy orders remain available in Orders."}</p>
      </section>}
    </> : <CustomerError />}
  </main>;
}
