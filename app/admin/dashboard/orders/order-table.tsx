import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { orderDateFormat, paymentMethodLabels, StatusBadge } from "@/components/order-presentation";
import { money as pkr, reconcile } from "@/lib/cod-settlement";
import { formatPrice } from "@/lib/format-price";
import {
  ORDERS_PATH, ordersHref,
  type OrderListing, type OrderQuery,
} from "./order-query";

const numberFormat = new Intl.NumberFormat("en-PK");
const focusClass = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800";
const paginationClass = "inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium";
const cellClass = "px-3 py-4";

export default function OrderTable({ listing, criteria }: { listing: OrderListing; criteria: OrderQuery }) {
  const { summary, orders, resultCount, offset, currentPage, pageCount } = listing;

  if (orders.length === 0) {
    return (
      <section aria-labelledby="order-results" className="rounded-xl border border-gray-100 bg-white px-6 py-10 text-center shadow-sm">
        <h3 id="order-results" className="font-semibold text-gray-800">
          {summary.total === 0 ? "No orders yet" : "No matching orders"}
        </h3>
        {summary.total === 0 ? (
          <p className="mt-2 text-sm text-gray-600">Orders placed through checkout will appear here.</p>
        ) : (
          <>
            <p className="mt-2 text-sm text-gray-600">Try a different search or clear the active filters.</p>
            <Link href={ORDERS_PATH} prefetch={false} className={`mt-4 inline-block rounded text-sm font-medium text-green-800 hover:underline ${focusClass}`}>
              Clear search and filters
            </Link>
          </>
        )}
      </section>
    );
  }

  return (
    <section aria-labelledby="order-results" className="min-w-0 rounded-xl border border-gray-100 bg-white shadow-sm">
      <div className="border-b border-gray-100 px-4 py-4 sm:px-5">
        <h3 id="order-results" className="font-semibold text-gray-800">Order results</h3>
        <p className="mt-1 text-sm text-gray-600">
          Showing {numberFormat.format(offset + 1)}–{numberFormat.format(offset + orders.length)} of {numberFormat.format(resultCount)} {resultCount === 1 ? "order" : "orders"}
        </p>
        <p className="mt-1 text-xs text-gray-600 xl:hidden">Scroll the table sideways to see all columns.</p>
      </div>

      <div tabIndex={0} role="region" aria-label="Scrollable orders table" className="overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-green-800">
        <table className="w-full min-w-[72rem] table-fixed text-left text-sm" aria-labelledby="order-results">
          <thead className="border-b bg-gray-50 text-gray-600">
            <tr>
              <th scope="col" className={`w-[13%] ${cellClass} font-semibold`}>Order number</th>
              <th scope="col" className={`w-[12%] ${cellClass} font-semibold`}>Customer</th>
              <th scope="col" className={`w-[13%] ${cellClass} font-semibold`}>Date and time <span className="block text-xs font-normal">PKT</span></th>
              <th scope="col" className={`w-[9%] ${cellClass} text-right font-semibold`}>Total (PKR)</th>
              <th scope="col" className={`w-[10%] ${cellClass} font-semibold`}>Order status</th>
              <th scope="col" className={`w-[10%] ${cellClass} font-semibold`}>Payment method</th>
              <th scope="col" className={`w-[12%] ${cellClass} font-semibold`}>Collection / payment</th>
              <th scope="col" className={`w-[12%] ${cellClass} font-semibold`}>COD settlement</th>
              <th scope="col" className={`w-[4%] ${cellClass} text-right font-semibold`}><span title="Total units purchased">Items</span></th>
              <th scope="col" className={`w-[5%] ${cellClass} text-right font-semibold`}>Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 text-gray-700">
            {orders.map((order) => {
              const href = ordersHref({ ...criteria, page: currentPage }, order.id);
              const cod = reconcile(order);
              return (
              <tr key={order.id} className="hover:bg-gray-50">
                <th scope="row" className={`${cellClass} font-semibold text-gray-800 [overflow-wrap:anywhere]`}><Link href={href} prefetch={false} className={`rounded text-green-800 hover:underline ${focusClass}`}>{order.orderNumber}</Link></th>
                <td className={`${cellClass} [overflow-wrap:anywhere]`}>{order.customerName}</td>
                <td className={cellClass}><time dateTime={order.createdAt.toISOString()}>{orderDateFormat.format(order.createdAt)}</time></td>
                <td className={`${cellClass} text-right font-medium tabular-nums`}>{formatPrice(Number(order.total), 2)}</td>
                <td className={cellClass}><StatusBadge kind="order" status={order.status} /></td>
                <td className={cellClass}>{paymentMethodLabels[order.paymentMethod]}</td>
                <td className={cellClass}>{cod ? <>
                  <p className="font-medium">{cod.collection}</p>
                  {order.codCollected !== null && <p className="text-xs tabular-nums">{pkr(order.codCollected)}</p>}
                </> : <StatusBadge kind="payment" status={order.paymentStatus} />}</td>
                <td className={cellClass}>{cod ? <>
                  <p className="font-medium">{cod.settlement}</p>
                  {order.payoutReceived !== null && <p className="text-xs tabular-nums">{pkr(order.payoutReceived)} received</p>}
                  {cod.balance !== null && !cod.balance.isZero() && <p className="text-xs tabular-nums">
                    {pkr(cod.balance.abs())} {cod.balance.lt(0) ? "excess" : "due"}
                  </p>}
                  {cod.review.length > 0 && cod.settlement !== "Needs review" && <p className="text-xs font-medium text-amber-900">Needs review</p>}
                </> : <span aria-label="Not applicable">—</span>}</td>
                <td className={`${cellClass} text-right tabular-nums`}>{numberFormat.format(order.itemCount)}</td>
                <td className={`${cellClass} text-right`}>
                  <Link href={href} prefetch={false} aria-label={`View order ${order.orderNumber}`} className={`rounded font-medium text-green-800 hover:underline ${focusClass}`}>View</Link>
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <nav aria-label="Order pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-4 py-4 sm:px-5">
        <p className="text-sm text-gray-600">Page {numberFormat.format(currentPage)} of {numberFormat.format(pageCount)}</p>
        <div className="flex flex-wrap items-center gap-2">
          {[
            { label: "Previous", icon: ChevronLeft, page: currentPage - 1, enabled: currentPage > 1 },
            { label: "Next", icon: ChevronRight, page: currentPage + 1, enabled: currentPage < pageCount },
          ].map(({ label, icon: Icon, page, enabled }) => {
            const content = <><Icon size={16} aria-hidden="true" />{label}</>;
            return enabled ? (
              <Link key={label} href={ordersHref({ ...criteria, page })} prefetch={false} className={`${paginationClass} text-gray-700 hover:bg-gray-50 ${focusClass}`}>{content}</Link>
            ) : (
              <span key={label} aria-disabled="true" className={`${paginationClass} bg-gray-50 text-gray-500`}>{content}</span>
            );
          })}
        </div>
      </nav>
    </section>
  );
}
