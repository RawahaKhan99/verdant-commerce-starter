import type { Prisma } from "@/app/generated/prisma/client";
import { OrderStatus, PaymentMethod, PaymentStatus } from "@/app/generated/prisma/enums";
import { settlementSelect } from "@/lib/cod-settlement";
import { prisma } from "@/lib/prisma";

export const ORDERS_PATH = "/admin/dashboard/orders";
export const ORDER_PAGE_SIZE = 20;
export const MAX_SEARCH_LENGTH = 120;
const MAX_PAGE = Math.floor(2_147_483_647 / ORDER_PAGE_SIZE) + 1;

// Orders requiring attention are awaiting shipment.
const attentionStatuses = new Set<OrderStatus>([
  OrderStatus.PENDING,
  OrderStatus.CONFIRMED,
  OrderStatus.PROCESSING,
]);

export type OrderSearchParams = Record<string, string | string[] | undefined>;

function enumValue<T extends string>(values: Record<T, T>, value: OrderSearchParams[string]) {
  return typeof value === "string" && Object.hasOwn(values, value) ? (value as T) : undefined;
}

export function readOrderQuery(params: OrderSearchParams) {
  const query = typeof params.q === "string"
    ? params.q.replaceAll("\0", "").trim().slice(0, MAX_SEARCH_LENGTH).toWellFormed().trimEnd()
    : "";
  const page = typeof params.page === "string" && /^[1-9]\d{0,8}$/.test(params.page)
    ? Number(params.page)
    : 1;

  return {
    query,
    status: enumValue(OrderStatus, params.status),
    paymentStatus: enumValue(PaymentStatus, params.paymentStatus),
    paymentMethod: enumValue(PaymentMethod, params.paymentMethod),
    sort: params.sort === "oldest" ? "oldest" as const : "newest" as const,
    page: page <= MAX_PAGE ? page : 1,
  };
}

export type OrderQuery = ReturnType<typeof readOrderQuery>;

export function ordersHref({ query, status, paymentStatus, paymentMethod, sort, page }: OrderQuery, orderId?: string) {
  const path = orderId ? `${ORDERS_PATH}/${encodeURIComponent(orderId)}` : ORDERS_PATH;
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (status) params.set("status", status);
  if (paymentStatus) params.set("paymentStatus", paymentStatus);
  if (paymentMethod) params.set("paymentMethod", paymentMethod);
  if (sort === "oldest") params.set("sort", sort);
  if (page > 1) params.set("page", String(page));

  const search = params.toString();
  return search ? `${path}?${search}` : path;
}

export async function getOrderListing({ query, status, paymentStatus, paymentMethod, sort, page }: OrderQuery) {
  // Prisma uses PostgreSQL ILIKE for case-insensitive contains. Treat wildcards as literal characters.
  const search: Prisma.StringFilter = {
    contains: query.replace(/[\\%_]/g, "\\$&"),
    mode: "insensitive",
  };
  const where: Prisma.OrderWhereInput = {
    status,
    paymentStatus,
    paymentMethod,
    OR: query ? [{ orderNumber: search }, { customerName: search }, { customerPhone: search }] : undefined,
  };
  const direction = sort === "oldest" ? "asc" : "desc";

  return prisma.$transaction(async (tx) => {
    const statusCounts = await tx.order.groupBy({ by: ["status"], _count: { _all: true } });
    const summary = { total: 0, pending: 0, attention: 0 };
    for (const group of statusCounts) {
      const count = group._count._all;
      summary.total += count;
      if (group.status === OrderStatus.PENDING) summary.pending = count;
      if (attentionStatuses.has(group.status)) summary.attention += count;
    }

    const resultCount = query || status || paymentStatus || paymentMethod
      ? await tx.order.count({ where })
      : summary.total;
    const pageCount = Math.max(1, Math.ceil(resultCount / ORDER_PAGE_SIZE));
    const currentPage = Math.min(page, pageCount);
    const offset = (currentPage - 1) * ORDER_PAGE_SIZE;

    const orders = resultCount > 0 ? await tx.order.findMany({
      where,
      orderBy: [{ createdAt: direction }, { id: direction }],
      skip: offset,
      take: ORDER_PAGE_SIZE,
      select: {
        id: true,
        orderNumber: true,
        customerName: true,
        createdAt: true,
        total: true,
        currency: true,
        ...settlementSelect,
        status: true,
        paymentMethod: true,
        paymentStatus: true,
      },
    }) : [];

    const quantities = orders.length > 0 ? await tx.orderItem.groupBy({
      by: ["orderId"],
      where: { orderId: { in: orders.map((order) => order.id) } },
      _sum: { quantity: true },
    }) : [];
    const quantitiesByOrder = new Map(quantities.map(({ orderId, _sum }) => [orderId, _sum.quantity]));

    return {
      summary,
      resultCount,
      currentPage,
      pageCount,
      offset,
      orders: orders.map((order) => ({ ...order, itemCount: quantitiesByOrder.get(order.id) ?? 0 })),
    };
  }, { isolationLevel: "RepeatableRead" });
}

export type OrderListing = Awaited<ReturnType<typeof getOrderListing>>;
