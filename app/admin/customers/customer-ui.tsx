import Link from "next/link";
import { customersHref } from "./customer-query";

export const card = "rounded-xl border border-gray-100 bg-white p-5 shadow-sm";
export const cell = "px-4 py-4 [overflow-wrap:anywhere]";
export const link = "rounded font-medium text-green-800 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800";
export const groupingNote = "Checkout contacts are grouped by exact stored phone, not verified identity. Shared numbers share history; different phone formats remain separate. Orders without a phone remain in Orders.";

export function CustomerError() {
  return <p role="alert" className={`${card} text-red-800`}>Unable to load checkout contacts. Reload the page to try again.</p>;
}

export function CustomerPagination({ currentPage, pageCount, query = "", id }: {
  currentPage: number; pageCount: number; query?: string; id?: string;
}) {
  return <nav aria-label={id ? "Contact order pages" : "Customer pages"} className="flex flex-wrap items-center justify-between gap-4 border-t p-4 text-sm">
    <p>Page {currentPage} of {pageCount}</p>
    <div className="flex gap-4">
      {currentPage > 1 ? <Link prefetch={false} className={link} href={customersHref(query, currentPage - 1, id)}>Previous</Link> : <span aria-disabled="true" className="text-gray-500">Previous</span>}
      {currentPage < pageCount ? <Link prefetch={false} className={link} href={customersHref(query, currentPage + 1, id)}>Next</Link> : <span aria-disabled="true" className="text-gray-500">Next</span>}
    </div>
  </nav>;
}
