import { Search } from "lucide-react";
import Link from "next/link";
import { orderStatusLabels, paymentMethodLabels, paymentStatusLabels } from "@/components/order-presentation";
import { MAX_SEARCH_LENGTH, ORDERS_PATH, ordersHref, type OrderQuery } from "./order-query";

const fieldClass = "block w-full min-w-0 rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800";
const resetClass = "rounded text-sm font-medium text-green-800 underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800";

export default function OrderFilters({ criteria }: { criteria: OrderQuery }) {
  const filters = [
    { name: "status", label: "Order status", value: criteria.status, labels: orderStatusLabels },
    { name: "paymentStatus", label: "Recorded payment status", value: criteria.paymentStatus, labels: paymentStatusLabels },
    { name: "paymentMethod", label: "Payment method", value: criteria.paymentMethod, labels: paymentMethodLabels },
  ];
  const activeFilterCount = filters.filter(({ value }) => value !== undefined).length;

  return (
    <form action={ORDERS_PATH} method="get" aria-label="Search and filter orders" className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm sm:p-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="sm:col-span-2">
          <label htmlFor="order-search" className="mb-1.5 block text-sm font-medium text-gray-700">Search orders</label>
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute left-3 top-3.5 text-gray-500" aria-hidden="true" />
            <input
              id="order-search"
              name="q"
              type="search"
              autoComplete="off"
              maxLength={MAX_SEARCH_LENGTH}
              defaultValue={criteria.query}
              placeholder="Order number, name, or phone"
              className={`${fieldClass} pl-9`}
            />
          </div>
        </div>

        {filters.map(({ name, label, value, labels }) => (
          <div key={name}>
            <label htmlFor={`order-${name}`} className="mb-1.5 block text-sm font-medium text-gray-700">{label}</label>
            <select id={`order-${name}`} name={name} defaultValue={value ?? ""} className={fieldClass}>
              <option value="">All</option>
              {Object.entries(labels).map(([option, text]) => <option key={option} value={option}>{text}</option>)}
            </select>
          </div>
        ))}

        <div>
          <label htmlFor="order-sort" className="mb-1.5 block text-sm font-medium text-gray-700">Sort by</label>
          <select id="order-sort" name="sort" defaultValue={criteria.sort} className={fieldClass}>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
        <button type="submit" className="rounded-lg bg-green-800 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-green-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800">
          Apply
        </button>
        {criteria.query && (
          <Link href={ordersHref({ ...criteria, query: "", page: 1 })} prefetch={false} className={resetClass}>Clear search</Link>
        )}
        {activeFilterCount > 0 && (
          <>
            <Link
              href={ordersHref({ ...criteria, status: undefined, paymentStatus: undefined, paymentMethod: undefined, page: 1 })}
              prefetch={false}
              className={resetClass}
            >
              Reset filters
            </Link>
            <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-medium text-green-800">
              {activeFilterCount} {activeFilterCount === 1 ? "filter" : "filters"} active
            </span>
          </>
        )}
      </div>
    </form>
  );
}
