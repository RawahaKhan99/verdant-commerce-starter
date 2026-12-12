import "server-only";
import { Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export const PAGE_SIZE = 20;
export type SearchParams = Record<string, string | string[] | undefined>;

export function readCustomerQuery(params: SearchParams) {
  return {
    query: typeof params.q === "string" ? params.q.replaceAll("\0", "").trim().slice(0, 120).toWellFormed().trimEnd() : "",
    page: typeof params.page === "string" && /^[1-9]\d{0,5}$/.test(params.page) ? Number(params.page) : 1,
  };
}

export function customersHref(query: string, page: number, id?: string) {
  const params = new URLSearchParams();
  if (query && !id) params.set("q", query);
  if (page > 1) params.set("page", String(page));
  const path = id ? `/admin/customers/${encodeURIComponent(id)}` : "/admin/customers";
  return params.size ? `${path}?${params}` : path;
}

function pagination(count: number, page: number) {
  const pageCount = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  return { count, currentPage, pageCount, offset: (currentPage - 1) * PAGE_SIZE };
}

type Contact = {
  id: string; customerName: string; customerPhone: string; customerEmail: string | null;
  createdAt: Date; orderCount: bigint;
};

// Prisma's distinct would deduplicate in application memory. PostgreSQL instead selects
// the latest snapshot and computes counts before LIMIT; only one page leaves the DB.
const contacts = Prisma.sql`WITH contacts AS (
  SELECT DISTINCT ON ("customerPhone") id, "customerName", "customerPhone", "customerEmail", "createdAt",
    count(*) OVER (PARTITION BY "customerPhone") AS "orderCount"
  FROM "Order" WHERE "customerPhone" ~ '[^[:space:]]'
  ORDER BY "customerPhone", "createdAt" DESC, id DESC
)`;

export async function getCustomerListing({ query, page }: ReturnType<typeof readCustomerQuery>) {
  const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
  const filter = query ? Prisma.sql`WHERE "customerName" ILIKE ${pattern}
    OR "customerPhone" ILIKE ${pattern} OR "customerEmail" ILIKE ${pattern}` : Prisma.empty;
  return prisma.$transaction(async tx => {
    const [counts] = await tx.$queryRaw<{ total: bigint; matched: bigint }[]>(Prisma.sql`
      ${contacts} SELECT (SELECT count(*) FROM contacts) AS total, count(*) AS matched FROM contacts ${filter}
    `);
    const pages = pagination(Number(counts.matched), page);
    const rows = await tx.$queryRaw<Contact[]>(Prisma.sql`
      ${contacts} SELECT * FROM contacts ${filter}
      ORDER BY "createdAt" DESC, id DESC LIMIT ${PAGE_SIZE} OFFSET ${pages.offset}
    `);
    return { ...pages, total: Number(counts.total), rows };
  }, { isolationLevel: "RepeatableRead" });
}

// The route identifies an existing order as an anchor, never a phone or email.
// Any order for the same exact stored phone opens the same contact history.
export async function getContactHistory(id: string, page: number) {
  return prisma.$transaction(async tx => {
    const anchor = await tx.order.findUnique({ where: { id }, select: { customerPhone: true } });
    if (!anchor?.customerPhone.trim()) return null;
    const where = { customerPhone: anchor.customerPhone };
    const count = await tx.order.count({ where });
    const pages = pagination(count, page);
    const contact = await tx.order.findFirstOrThrow({
      where, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { customerName: true, customerPhone: true, customerEmail: true },
    });
    const orders = await tx.order.findMany({
      where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: pages.offset, take: PAGE_SIZE,
      select: { id: true, orderNumber: true, createdAt: true, status: true, total: true, currency: true },
    });
    return { ...pages, contact, orders };
  }, { isolationLevel: "RepeatableRead" });
}
