import "server-only";
import { Prisma } from "@/app/generated/prisma/client";
import { codSettlementStatuses, reconcile, settlementScope, settlementSelect } from "@/lib/cod-settlement";
import { prisma } from "@/lib/prisma";
import type { OrderSearchParams } from "../orders/order-query";

export const REPORT_PATH = "/admin/dashboard/cod-reconciliation";
export const PAGE_SIZE = 20;
const scope = { paymentMethod: settlementScope.paymentMethod, currency: settlementScope.currency };
const karachiOffset = new Intl.DateTimeFormat("en-PK", {
  timeZone: "Asia/Karachi", timeZoneName: "longOffset",
});

function readDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000-")) return null;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}

function karachiMidnight(day: Date) {
  const offset = karachiOffset.formatToParts(day).find(part => part.type === "timeZoneName")?.value;
  const [, sign, hours, minutes, seconds] = /^GMT([+-])(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(offset ?? "") ?? [];
  if (!sign) throw new Error("Karachi time zone offset is unavailable");
  const milliseconds = (Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds ?? 0)) * 1000;
  return new Date(day.getTime() - (sign === "+" ? milliseconds : -milliseconds));
}

export function readReportQuery(params: OrderSearchParams) {
  const from = typeof params.from === "string" ? params.from : "";
  const to = typeof params.to === "string" ? params.to : "";
  const partner = typeof params.partner === "string" ? params.partner : "";
  const settlement = codSettlementStatuses.find(status => status === params.settlement);
  const page = typeof params.page === "string" && /^[1-9]\d{0,8}$/.test(params.page) ? Number(params.page) : 1;
  const firstDay = readDate(from);
  const lastDay = readDate(to);
  const invalid = Array.isArray(params.from) || Array.isArray(params.to) ||
    (from !== "" && firstDay === null) || (to !== "" && lastDay === null) ||
    (firstDay !== null && lastDay !== null && firstDay > lastDay);
  if (lastDay) lastDay.setUTCDate(lastDay.getUTCDate() + 1);
  return {
    from, to, partner, settlement, page, invalid,
    start: firstDay ? karachiMidnight(firstDay) : undefined,
    end: lastDay ? karachiMidnight(lastDay) : undefined,
  };
}

type ReportQuery = ReturnType<typeof readReportQuery>;

export function reportHref({ from, to, partner, settlement }: ReportQuery, page: number) {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  if (partner) params.set("partner", partner);
  if (settlement) params.set("settlement", settlement);
  if (page > 1) params.set("page", String(page));
  return params.size ? `${REPORT_PATH}?${params}` : REPORT_PATH;
}

function emptyTotal() {
  return { amount: new Prisma.Decimal(0), known: 0, incomplete: 0 };
}

function add(total: ReturnType<typeof emptyTotal>, amount: Prisma.Decimal | null) {
  if (amount === null) total.incomplete++;
  else {
    total.amount = total.amount.plus(amount);
    total.known++;
  }
}

export async function getReport({ start, end, partner, settlement, page, invalid }: ReportQuery) {
  const [partners, orders] = await Promise.all([
    prisma.order.groupBy({ by: ["courierName"], where: { ...scope, courierName: { not: null } }, orderBy: { courierName: "asc" } }),
    invalid ? [] : prisma.order.findMany({
      where: {
        ...scope,
        createdAt: { gte: start, lt: end },
        ...(partner === "unrecorded" ? { OR: [{ courierName: null }, { courierName: "" }] }
          : partner.startsWith("name:") ? { courierName: partner.slice(5) } : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true, orderNumber: true, createdAt: true, courierName: true,
        status: true, paymentMethod: true, paymentStatus: true, currency: true, total: true, ...settlementSelect,
      },
    }),
  ]);
  const totals = {
    collected: emptyTotal(), withheld: emptyTotal(), received: emptyTotal(),
    outstanding: emptyTotal(), excess: emptyTotal(),
  };
  const rows = [];
  const zero = new Prisma.Decimal(0);
  let reviewCount = 0;
  for (const order of orders) {
    const cod = reconcile(order);
    if (!cod || (settlement && cod.settlement !== settlement)) continue;
    rows.push({ ...order, cod });
    if (cod.review.length > 0) reviewCount++;
    if (cod.unpaidCancellation) continue;
    add(totals.collected, order.codCollected);
    add(totals.withheld, cod.invalidWithholding ? null : order.courierWithheld);
    add(totals.received, order.payoutReceived);
    const balance = cod.invalidWithholding ? null : cod.balance;
    add(totals.outstanding, balance === null || balance.gte(0) ? balance : zero);
    add(totals.excess, balance === null || balance.lt(0) ? balance?.abs() ?? null : zero);
  }
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const offset = (currentPage - 1) * PAGE_SIZE;
  return {
    partners: partners.flatMap(({ courierName }) => courierName ? [courierName] : []),
    totals, reviewCount, count: rows.length, currentPage, pageCount, offset,
    rows: rows.slice(offset, offset + PAGE_SIZE),
  };
}

export type CodReport = Awaited<ReturnType<typeof getReport>>;
