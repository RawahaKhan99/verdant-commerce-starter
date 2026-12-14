import Link from "next/link";
import { redirect } from "next/navigation";
import { orderDateFormat } from "@/components/order-presentation";
import { isActiveAdmin } from "@/lib/admin-auth";
import { codSettlementStatuses, money } from "@/lib/cod-settlement";
import { ORDERS_PATH, type OrderSearchParams } from "../orders/order-query";
import { getReport, readReportQuery, reportHref, REPORT_PATH, type CodReport } from "./report-query";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata = { title: "COD reconciliation", referrer: "no-referrer" } as const;

const panel = "rounded-xl border border-gray-100 bg-white shadow-sm";
const input = "mt-1 block w-full min-w-0 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 focus-visible:outline-green-800";
const link = "rounded font-medium text-green-800 underline-offset-4 hover:underline focus-visible:outline-green-800";
const totalsLabels = {
  collected: "Customer collections",
  withheld: "Fees withheld",
  received: "Remittances received",
  outstanding: "Outstanding remittance",
  excess: "Over-remittance",
} satisfies Record<keyof CodReport["totals"], string>;
const totalFields = Object.keys(totalsLabels) as Array<keyof typeof totalsLabels>;

function ReportResults({ report, query }: { report: CodReport; query: ReturnType<typeof readReportQuery> }) {
  return <>
    <dl aria-label="Totals across matching orders" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {totalFields.map(key => {
        const total = report.totals[key];
        return <div key={key} className={`${panel} min-w-0 p-4`}>
          <dt className="text-sm font-medium text-gray-700">{totalsLabels[key]}</dt>
          <dd className="mt-2 text-xl font-semibold tabular-nums text-green-900 [overflow-wrap:anywhere]">
            {total.known === 0 && total.incomplete > 0 ? "Unknown" : money(total.amount)}
          </dd>
          {total.incomplete > 0 && <dd className="mt-1 text-xs font-medium text-amber-900">
            Incomplete · {total.incomplete} {total.incomplete === 1 ? "order" : "orders"} with unknown or invalid amounts
          </dd>}
        </div>;
      })}
    </dl>
    <section aria-labelledby="reconciliation-orders" className={`${panel} min-w-0`}>
      <div className="p-4 sm:px-5">
        <h2 id="reconciliation-orders" className="font-semibold text-gray-800">Matching orders</h2>
        <p className="mt-1 text-sm text-gray-600">
          {report.count === 0 ? "No PKR COD orders match these filters."
            : `Showing ${report.offset + 1}–${report.offset + report.rows.length} of ${report.count} orders`}
          {report.reviewCount > 0 && ` · ${report.reviewCount} flagged for review`}
        </p>
      </div>
      {report.rows.length > 0 && <div tabIndex={0} role="region" aria-label="Scrollable reconciliation table"
        className="overflow-x-auto focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-green-800">
        <table className="w-full min-w-[65rem] text-left text-sm" aria-labelledby="reconciliation-orders">
          <thead className="border-y border-gray-100 bg-gray-50 text-gray-700">
            <tr>
              <th scope="col" className="px-3 py-3">Order</th>
              <th scope="col" className="px-3 py-3">Order placed (PKT)</th>
              <th scope="col" className="px-3 py-3">Delivery partner</th>
              {["Collected", "Withheld", "Expected", "Received", "Balance"].map(label =>
                <th scope="col" key={label} className="px-3 py-3 text-right">{label}</th>)}
              <th scope="col" className="px-3 py-3">Settlement</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 text-gray-800">
            {report.rows.map(order => {
              const { cod } = order;
              return <tr key={order.id} className="align-top">
                <th scope="row" className="px-3 py-3 [overflow-wrap:anywhere]">
                  <Link href={`${ORDERS_PATH}/${encodeURIComponent(order.id)}`} prefetch={false} className={link}>{order.orderNumber}</Link>
                </th>
                <td className="px-3 py-3">
                  <time dateTime={order.createdAt.toISOString()}>{orderDateFormat.format(order.createdAt)}</time>
                </td>
                <td className="max-w-40 px-3 py-3 [overflow-wrap:anywhere]">{order.courierName || "Unrecorded"}</td>
                <Amount value={order.codCollected} />
                <Amount value={order.courierWithheld}>
                  {cod.separatelyBilled?.gt(0) &&
                    <span className="block text-xs text-gray-600">{money(cod.separatelyBilled)} billed separately</span>}
                </Amount>
                <Amount value={cod.remittance} missing={cod.unpaidCancellation ? "Not applicable" : "Undetermined"} />
                <Amount value={order.payoutReceived} />
                <Amount value={cod.unpaidCancellation ? null : cod.balance?.abs() ?? null}
                  missing={cod.unpaidCancellation ? "Not applicable" : "Undetermined"}>
                  {cod.balance?.lt(0) && <span className="block text-xs text-gray-600">Excess</span>}
                </Amount>
                <td className="min-w-44 px-3 py-3">
                  <p className="font-medium">{cod.settlement}</p>
                  {cod.review.length > 0 && <details className="mt-1 text-xs text-amber-900">
                    <summary className="cursor-pointer">Review details</summary>
                    <ul className="mt-1 list-disc space-y-1 pl-4">
                      {cod.review.map(issue => <li key={issue}>{issue}</li>)}
                    </ul>
                  </details>}
                </td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>}
      {report.pageCount > 1 && <nav aria-label="Reconciliation pages" className="flex flex-wrap items-center justify-between gap-4 border-t border-gray-100 p-4 text-sm">
        <p className="text-gray-700">Page {report.currentPage} of {report.pageCount}</p>
        <div className="flex gap-4">
          {report.currentPage > 1 && <Link className={link} prefetch={false} href={reportHref(query, report.currentPage - 1)}>Previous</Link>}
          {report.currentPage < report.pageCount && <Link className={link} prefetch={false} href={reportHref(query, report.currentPage + 1)}>Next</Link>}
        </div>
      </nav>}
    </section>
  </>;
}

function Amount({ value, missing = "Unrecorded", children }: {
  value: Parameters<typeof money>[0] | null;
  missing?: string;
  children?: React.ReactNode;
}) {
  return <td className="px-3 py-3 text-right tabular-nums">
    {value === null ? <span className="text-gray-600">{missing}</span> : money(value)}
    {children}
  </td>;
}

export default async function CodReconciliationPage({ searchParams }: { searchParams: Promise<OrderSearchParams> }) {
  if (!(await isActiveAdmin())) redirect("/admin/login");
  const query = readReportQuery(await searchParams);
  const report = await getReport(query).catch(() => {
    console.error("Failed to load the COD reconciliation report.");
    return null;
  });
  return <main className="mx-auto max-w-7xl space-y-5 px-4 py-8 sm:px-6 sm:py-10">
    <header>
      <h1 className="text-2xl font-bold text-gray-800">COD reconciliation</h1>
      <p className="mt-2 max-w-3xl text-sm text-gray-600">
        Figures show current recorded totals for PKR cash-on-delivery orders. A payout entered later updates the balance in the order’s original placement date range.
      </p>
    </header>
    {report ? <>
      <form action={REPORT_PATH} method="get" aria-label="Filter COD reconciliation" className={`${panel} p-4 sm:p-5`}>
        <div className="grid gap-4 lg:grid-cols-4">
          <fieldset className="grid min-w-0 gap-3 sm:grid-cols-2 lg:col-span-2">
            <legend className="mb-1 text-sm font-semibold text-gray-800">Order placed (PKT)</legend>
            <label className="text-sm font-medium text-gray-700">From<input className={input} name="from" type="date" defaultValue={query.from} /></label>
            <label className="text-sm font-medium text-gray-700">Through<input className={input} name="to" type="date" defaultValue={query.to} /></label>
          </fieldset>
          <label className="self-end text-sm font-medium text-gray-700">Delivery partner
            <select className={input} name="partner" defaultValue={query.partner}>
              <option value="">All partners</option>
              <option value="unrecorded">Unrecorded</option>
              {report.partners.map(name => <option key={name} value={`name:${name}`}>{name}</option>)}
            </select>
          </label>
          <label className="self-end text-sm font-medium text-gray-700">Settlement status
            <select className={input} name="settlement" defaultValue={query.settlement ?? ""}>
              <option value="">All statuses</option>
              {codSettlementStatuses.map(status => <option key={status} value={status}>{status}</option>)}
            </select>
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-4 text-sm">
          <button type="submit" className="rounded-lg bg-green-800 px-4 py-2 font-medium text-white hover:bg-green-900 focus-visible:outline-green-800">Apply filters</button>
          <Link href={REPORT_PATH} prefetch={false} className={link}>Reset filters</Link>
        </div>
      </form>
      {query.invalid
        ? <p role="alert" className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">Enter valid placement dates in chronological order.</p>
        : <ReportResults report={report} query={query} />}
    </> : <p role="alert" className={`${panel} p-4 text-sm text-red-700`}>Unable to load the report. Reload the page to try again.</p>}
  </main>;
}
