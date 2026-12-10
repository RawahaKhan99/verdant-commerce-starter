import { Activity, Banknote, CalendarDays, ChevronDown, CircleHelp, ReceiptText, Wallet } from "lucide-react";
import { formatPrice } from "@/lib/format-price";
import type { SalesReport } from "./report-week";

const panel = "min-w-0 rounded-2xl border border-[#dce5dc] bg-white p-5 shadow-sm sm:p-6";
const heading = "text-xl font-semibold tracking-tight text-forest";
const number = "mt-4 text-3xl font-semibold tracking-tight text-forest tabular-nums sm:text-4xl";
const money = (paisa: number | null | undefined) => paisa == null ? "Unavailable" : formatPrice(paisa / 100, 2);

function ReportChart({ report, trend = false }: { report: SalesReport; trend?: boolean }) {
  const max = Math.max(1, ...report.days.map(day => day.paisa ?? 0));
  const points = report.days.map((day, i) => [20 + i * 40, 54 - 48 * (day.paisa ?? 0) / max]);
  return (
    <figure aria-label={trend ? "Daily collected sales trend" : "Daily collected earnings in PKR"} className="mt-5">
      <div className={`relative flex flex-col justify-between ${trend ? "h-16" : "h-28"}`}>
        {[0, 1, 2].map(line => <div key={line} aria-hidden="true" className="border-t border-dashed border-[#d8e3da]" />)}
        {report.reason ? (
          <p className="absolute inset-0 grid place-content-center justify-items-center gap-1 px-2 text-center text-xs text-gray-600">
            {!trend && <CircleHelp size={18} aria-hidden="true" className="text-leaf" />}
            <span className="bg-white px-2 py-1">{report.reason}</span>
          </p>
        ) : trend ? (
          <svg aria-hidden="true" viewBox="0 0 280 60" preserveAspectRatio="none" className="absolute inset-0 h-full w-full text-leaf">
            <polyline points={points.map(point => point.join(",")).join(" ")} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            {points.map(([x, y]) => <circle key={x} cx={x} cy={y} r="2.5" fill="currentColor" />)}
          </svg>
        ) : (
          <div aria-hidden="true" className="absolute inset-0 grid grid-cols-7 items-end justify-items-center">
            {report.days.map(day => <div key={day.iso} className="w-1/2 max-w-10 rounded-t bg-leaf"
              style={{ height: day.paisa ? `${100 * day.paisa / max}%` : 2 }} />)}
          </div>
        )}
        {!trend && report.amounts?.total === 0 && (
          <p className="absolute inset-0 grid place-items-center text-center text-xs text-gray-600">
            <span className="bg-white px-2 py-1">No collected PKR sales recorded.</span>
          </p>
        )}
      </div>
      <div aria-hidden="true" className="mt-2 grid grid-cols-7 text-center text-xs text-gray-600">
        {report.days.map(day => <span key={day.iso}>{day.weekday}</span>)}
      </div>
      <figcaption className="sr-only">Daily values for both charts are listed in the Daily values table.</figcaption>
    </figure>
  );
}

function Period({ range }: { range: string }) {
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs leading-5 text-gray-600">
      <CalendarDays size={14} aria-hidden="true" className="text-leaf" />
      <span>{range}</span><span>· PKT · Today so far</span>
    </p>
  );
}

export default function SalesReports({ report }: { report: SalesReport }) {
  const earnings = money(report.amounts?.total);
  return (
    <div className="mt-5 grid items-start gap-4 md:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] xl:gap-5">
      <section aria-labelledby="earnings-heading" className={panel}>
        <div className="flex items-start justify-between gap-3">
          <div><h2 id="earnings-heading" className={heading}>Earning Reports</h2>
            <p className="mt-1 text-sm text-gray-600">Weekly Earnings Overview</p></div>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-mint text-forest"><Banknote size={19} aria-hidden="true" /></span>
        </div>
        <p className={number}><span className="sr-only">Weekly earnings </span>{earnings}</p>
        <Period range={report.range} />
        <ReportChart report={report} />
        <dl className="mt-6 grid grid-cols-1 gap-3 border-t border-[#dfe7df] pt-4 min-[420px]:grid-cols-3">
          {[
            { label: "Earnings", value: earnings, icon: Banknote },
            { label: "Profits", value: "Unavailable", icon: Wallet },
            { label: "Expense", value: "Unavailable", icon: ReceiptText },
          ].map(({ label, value, icon: Icon }) => (
            <div key={label} className="flex items-center justify-between gap-2 min-[420px]:block">
              <dt className="flex items-center gap-1.5 text-xs text-gray-600"><Icon size={15} aria-hidden="true" className="text-leaf" />{label}</dt>
              <dd className="text-sm font-semibold text-ink min-[420px]:mt-1">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs leading-5 text-gray-600">The store has no product cost or expense records.</p>
        <details className="group mt-4 border-t border-[#dfe7df] pt-3">
          <summary className="flex w-fit cursor-pointer list-none items-center gap-2 rounded text-sm font-semibold text-forest focus-visible:outline-forest">
            Daily values<ChevronDown size={15} aria-hidden="true" className="group-open:rotate-180" />
          </summary>
          <table className="mt-3 w-full text-left text-sm">
            <caption className="sr-only">Daily collected sales in PKR for both reports</caption>
            <thead className="text-xs text-gray-600"><tr><th scope="col" className="pb-2">Date (PKT)</th><th scope="col" className="pb-2 text-right">Collected sales</th></tr></thead>
            <tbody>{report.days.map((day, index) => (
              <tr key={day.iso} className="border-t border-[#e7ede6]">
                <th scope="row" className="py-2 font-normal"><time dateTime={day.iso}>{day.label}</time>{index === report.days.length - 1 && " · Today so far"}</th>
                <td className="py-2 text-right tabular-nums">{money(day.paisa)}</td>
              </tr>
            ))}</tbody>
          </table>
        </details>
      </section>
      <section aria-labelledby="daily-heading" className={panel}>
        <div className="flex items-start justify-between gap-2">
          <h2 id="daily-heading" className={heading}>Average Daily Sales</h2>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-mint text-forest"><Activity size={18} aria-hidden="true" /></span>
        </div>
        <p className="mt-1 text-sm text-gray-600">Collected sales per day in PKR</p>
        <p className={number}>{money(report.amounts?.average)}</p>
        <Period range={report.range} />
        <ReportChart report={report} trend />
        <p className="mt-5 border-t border-[#dfe7df] pt-3 text-xs leading-5 text-gray-600">Weekly earnings divided by all seven calendar days, including days with zero sales.</p>
      </section>
    </div>
  );
}
