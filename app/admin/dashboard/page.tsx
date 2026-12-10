import type { Metadata } from "next";
import { ArrowUpRight, CalendarDays, ClipboardList, Clock3, Package } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isActiveAdmin } from "@/lib/admin-auth";
import { pendingOrdersHref } from "../admin-destinations";
import { getDashboardMetrics } from "./dashboard-query";
import { getSalesReport } from "./report-week";
import SalesReports from "./sales-reports";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const active = await isActiveAdmin().catch(() => {
    console.error("Unable to verify dashboard access.");
    return null;
  });
  if (active === false) redirect("/admin/login");
  const metrics = active ? await getDashboardMetrics() : null;
  const now = new Date();
  const report = getSalesReport(metrics?.hasUndatedSales ?? null, now);
  const cards = [
    { name: "Total Products", description: "Active catalogue", value: metrics?.products, icon: Package, href: "/admin/dashboard/products" },
    { name: "Total Orders", description: "All order statuses", value: metrics?.totalOrders, icon: ClipboardList, href: "/admin/dashboard/orders" },
    { name: "Pending Orders", description: "Awaiting confirmation", value: metrics?.pendingOrders, icon: Clock3, href: pendingOrdersHref },
  ];
  return (
    <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 sm:py-9 lg:px-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="font-[Georgia,serif] text-4xl tracking-tight text-forest sm:text-[42px]">Dashboard</h1>
        <p className="flex items-center gap-2 text-sm text-[#506254]">
          <CalendarDays size={16} aria-hidden="true" />
          <time dateTime={report.days[6].iso}>{now.toLocaleDateString("en-GB", { timeZone: "Asia/Karachi", weekday: "short", day: "numeric", month: "short", year: "numeric" })} · PKT</time>
        </p>
      </header>
      <div aria-label="Store totals" role="group" className="grid gap-3 sm:grid-cols-3 xl:gap-5">
        {cards.map(({ name, description, value, icon: Icon, href }) => (
          <Link key={name} href={href} prefetch={false}
            className="group relative grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 rounded-2xl border border-[#dce5dc] bg-white px-4 py-4 shadow-sm transition-colors hover:border-leaf focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest xl:px-5">
            <span className="row-span-3 grid h-10 w-10 place-items-center rounded-xl bg-mint text-forest sm:row-span-1 sm:h-8 sm:w-8"><Icon size={18} strokeWidth={1.7} aria-hidden="true" /></span>
            <ArrowUpRight size={15} aria-hidden="true" className="absolute right-4 top-4 text-[#617665] group-hover:text-forest" />
            <span className="block pr-3 text-sm font-semibold text-gray-700">{name}</span>
            <span className={`block font-semibold leading-tight tracking-tight text-forest tabular-nums sm:col-span-2 sm:mt-2 ${value == null ? "text-lg" : "text-3xl"}`}>{value?.toLocaleString("en-PK") ?? "Unavailable"}</span>
            <span className="mt-1 block text-xs text-gray-600 sm:col-span-2">{description}</span>
          </Link>
        ))}
      </div>
      {cards.some(card => card.value == null) && <p role="status" className="mt-3 text-sm text-gray-600">Some store counts could not be loaded. Reload to try again.</p>}
      <SalesReports report={report} />
    </main>
  );
}
