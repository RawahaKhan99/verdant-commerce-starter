import { DeliveryExpense } from "../../delivery-rates/expense";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Prisma } from "@/app/generated/prisma/client";
import { isActiveAdmin } from "@/lib/admin-auth";
import { formatPrice } from "@/lib/format-price";
import { cancellationReasonLabels, getCancellationBlock } from "@/lib/order-cancellation";
import { getOrderStatusAction, isValidOrderId } from "@/lib/order-status";
import { prisma } from "@/lib/prisma";
import { ordersHref, readOrderQuery, type OrderSearchParams } from "../order-query";
import { orderDateFormat, orderStatusLabels, paymentMethodLabels, StatusBadge } from "@/components/order-presentation";
import { CopyButton } from "@/components/copy-button";
import { PrintButton, ReferenceImage } from "./order-controls";
import { reconcile, settlementSelect, settlementSnapshot } from "@/lib/cod-settlement";
import { settlementFields, settlementLabels } from "@/lib/settlement-fields";
import { SettlementForm } from "./settlement-form";
import OrderStatusControl from "./order-status-control";
import OrderCancellationControl from "./order-cancellation-control";
import { availableOutcomes, isDeliveryOutcome } from "@/lib/delivery-outcome";
import OutcomeForm from "./outcome-form";
import OrderDeliveryForm from "./order-delivery-form";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const metadata: Metadata = {
  title: "Order Details", referrer: "no-referrer", robots: { index: false, follow: false },
};

async function getOrder(id: string) {
  const [order] = await prisma.$transaction([prisma.order.findUnique({
    where: { id },
    select: {
      id: true, orderNumber: true, createdAt: true, updatedAt: true, status: true,
      stockDeductedAt: true,
      paymentMethod: true, paymentStatus: true, currency: true, total: true, subtotal: true, deliveryFee: true, deliveryArea: true,
      ...settlementSelect, settlementRevision: true,
      settlementHistory: { orderBy: { revision: "desc" }, select: {
        revision: true, createdAt: true, before: true, after: true, admin: { select: { name: true } },
      } },
      customerName: true, customerPhone: true, customerEmail: true,
      addressLine1: true, addressLine2: true, city: true, province: true, postalCode: true, deliveryInstructions: true,
      courierName: true, trackingNumber: true, trackingUrl: true, handedOverAt: true, deliveryRevision: true,
      statusHistory: {
        orderBy: [{ createdAt: "asc" }, { deliveryRevision: "asc" }, { id: "asc" }],
        select: {
          id: true, createdAt: true, fromStatus: true, toStatus: true,
          attemptReason: true, redeliveryDate: true, restocked: true, cancellationReason: true, cancellationNote: true, admin: { select: { name: true } },
        },
      },
      items: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: {
          id: true, productName: true, productSlug: true, unitPrice: true, quantity: true, lineTotal: true,
          product: { select: { image: true } },
        },
      },
    },
  })], { isolationLevel: "RepeatableRead" });
  return order;
}

const card = "min-w-0 rounded-xl border border-gray-100 bg-white p-5 shadow-sm sm:p-6 print:border-gray-300 print:p-3 print:shadow-none";
const heading = "mb-4 text-lg font-semibold text-gray-800";
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="min-w-0"><dt className="mb-1 text-xs font-medium text-gray-600">{label}</dt><dd>{children}</dd></div>;
}

export default async function OrderDetails({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<OrderSearchParams & { costResult?: string }>;
}) {
  const active = await isActiveAdmin().catch(() => null);
  if (active === false) redirect("/admin/login");
  const { id } = await params;
  const criteria = await searchParams;
  const back = ordersHref(readOrderQuery(criteria));
  let order: Awaited<ReturnType<typeof getOrder>> | undefined;
  if (active) {
    if (!isValidOrderId(id)) notFound();
    order = await getOrder(id).catch(error => {
      const code = error instanceof Prisma.PrismaClientKnownRequestError ? error.code : "unexpected";
      console.error("Failed to load admin order details", code);
      return undefined;
    });
    if (order === null) notFound();
  }
  return (
    <main className="text-sm text-gray-800 [overflow-wrap:anywhere]">
      <div className="mx-auto max-w-7xl space-y-5 px-4 py-8 sm:px-6 print:max-w-none print:space-y-3 print:p-0">
        <Link href={back} prefetch={false} className="inline-flex items-center gap-2 rounded text-sm font-medium text-forest hover:underline focus-visible:outline-green-800 print:hidden">
          <ArrowLeft size={16} aria-hidden="true" />Back to Orders
        </Link>
        {criteria.costResult === "saved" && <p role="status">Actual delivery cost saved.</p>}
        {criteria.costResult === "invalid" && <p role="alert">Enter a cost from 0 to 9,999,999.99 PKR with up to two decimals.</p>}
        {criteria.costResult === "conflict" && <p role="alert">Cost changed. Review the latest amount before saving again.</p>}
        {order ? <OrderSummary order={order} /> : <p role="alert" className={card}>Unable to load order details. Please reload to try again.</p>}
      </div>
    </main>
  );
}

function OrderSummary({ order }: { order: NonNullable<Awaited<ReturnType<typeof getOrder>>> }) {
  const money = (amount: typeof order.total) => formatPrice(amount.toNumber(), 2, order.currency);
  const address = [order.addressLine1, order.addressLine2, order.deliveryArea, [order.city, order.province].filter(Boolean).join(", "), order.postalCode].filter(Boolean).join("\n");
  const units = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const discrepancies = [];
  if (order.items.some(item => !item.unitPrice.times(item.quantity).equals(item.lineTotal))) discrepancies.push("A line total differs from its unit price multiplied by quantity.");
  if (!order.items.reduce((balance, item) => balance.minus(item.lineTotal), order.subtotal).isZero()) discrepancies.push("The line totals differ from the stored subtotal.");
  if (!order.subtotal.plus(order.deliveryFee).equals(order.total)) discrepancies.push("Subtotal and delivery fee differ from the stored total.");
  const cod = reconcile(order);
  const recordedAmount = (amount: typeof order.total | null) => amount === null ? "Unrecorded" : money(amount);
  const method = paymentMethodLabels[order.paymentMethod];
  const statusAction = getOrderStatusAction(order.status);
  const dispatch = statusAction?.next === "SHIPPED";
  const delivery = { courierName: order.courierName, trackingNumber: order.trackingNumber, trackingUrl: order.trackingUrl };
  const outcomes = availableOutcomes(order.status);
  const firstRecordedStatus = order.statusHistory[0]?.fromStatus ?? order.status;
  const cancellation = order.statusHistory.find(event => event.toStatus === "CANCELLED" && event.cancellationReason);
  const cancellationSummary = order.status === "CANCELLED"
    ? cancellation && order.stockDeductedAt
      ? `Order cancelled. Units returned to stock: ${units.toLocaleString("en-PK")}.`
      : "Order cancelled. Inventory restoration details are unavailable."
    : undefined;
  const blocked = getCancellationBlock(order) ??
    (order.stockDeductedAt && (order.items.length === 0 || order.items.some(item => item.quantity <= 0))
      ? "The saved order quantities could not be verified for inventory restoration."
      : undefined);
  return (
    <>
      <section className={card}>
        <p className="hidden font-semibold text-green-800 print:block">Verdant Commerce · Internal order summary</p>
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="mb-1 text-sm text-gray-600">Order number</p>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="min-w-0 text-2xl font-bold text-green-800">{order.orderNumber}</h1>
              <CopyButton label="Copy order number" value={order.orderNumber} />
            </div>
          </div>
          <PrintButton />
        </div>
        <dl className={`grid gap-4 sm:grid-cols-3 ${cod ? "lg:grid-cols-4 xl:grid-cols-7" : "lg:grid-cols-6"} print:grid-cols-3`}>
          <Field label="Created (PKT)"><time dateTime={order.createdAt.toISOString()}>{orderDateFormat.format(order.createdAt)}</time></Field>
          <Field label="Last updated (PKT)"><time dateTime={order.updatedAt.toISOString()}>{orderDateFormat.format(order.updatedAt)}</time></Field>
          <Field label="Order status"><StatusBadge kind="order" status={order.status} /></Field>
          {cod ? <>
            <Field label="Customer collection"><strong>{cod.collection}</strong></Field>
            <Field label="COD settlement"><strong>{cod.settlement}</strong></Field>
          </> : <Field label="Payment status"><StatusBadge kind="payment" status={order.paymentStatus} /></Field>}
          <Field label="Payment method">{method}</Field>
          <Field label="Order total"><strong>{money(order.total)}</strong></Field>
        </dl>
      </section>
      {!dispatch && order.status !== "RETURN_IN_TRANSIT" && <OrderStatusControl
        orderId={order.id}
        orderNumber={order.orderNumber}
        status={order.status}
        statusLabel={orderStatusLabels[order.status]}
        revision={order.deliveryRevision}
        badge={<StatusBadge kind="order" status={order.status} />}
        action={statusAction && { ...statusAction, nextLabel: orderStatusLabels[statusAction.next] }}
      />}
      {(dispatch || isDeliveryOutcome(order.status) || order.status === "SHIPPED" || order.status === "DELIVERED") && (
        <section className={card} aria-labelledby="order-delivery-heading">
          <h2 id="order-delivery-heading" className={heading}>Shipment details</h2>
          {dispatch ? (
            <OrderDeliveryForm key="dispatch" orderId={order.id} />
          ) : (
            <>
              <dl className="grid gap-4 sm:grid-cols-3">
                <Field label="Handover time (PKT)">{order.handedOverAt ? (
                  <time dateTime={order.handedOverAt.toISOString()}>{orderDateFormat.format(order.handedOverAt)}</time>
                ) : "Not recorded"}</Field>
                <Field label="Delivery provider">{order.courierName ?? "Not provided"}</Field>
                <Field label="Booking or tracking reference">
                  <div className="flex flex-wrap items-center gap-2">
                    {order.trackingNumber ?? "Not provided"}
                    {order.trackingNumber && <CopyButton label="Copy tracking number" value={order.trackingNumber} />}
                  </div>
                </Field>
                {order.trackingUrl && <Field label="Customer tracking URL">{order.trackingUrl}</Field>}
              </dl>
              {order.status === "SHIPPED" && (
                <OrderDeliveryForm key={JSON.stringify([order.updatedAt, delivery])} orderId={order.id} expectedDelivery={delivery}
                  providerRequired={Boolean(order.handedOverAt)} />
              )}
            </>
          )}
        </section>
      )}
      {cod && <section className={card} aria-labelledby="settlement-heading">
        <h2 id="settlement-heading" className={heading}>COD settlement</h2>
        <dl className="grid gap-4 tabular-nums sm:grid-cols-3">
          <Field label="Order total">{money(order.total)}</Field>
          <Field label="Customer delivery fee">{money(order.deliveryFee)}</Field>
          <Field label="Recorded customer collection">{recordedAmount(order.codCollected)}</Field>
          <Field label="Actual delivery partner cost">{recordedAmount(order.actualDeliveryCost)}</Field>
          <Field label="Withheld by delivery partner">{recordedAmount(order.courierWithheld)}</Field>
          <Field label="Separately billed delivery cost">{cod.separatelyBilled === null ? "Undetermined" : money(cod.separatelyBilled)}</Field>
          <Field label="Expected remittance">{cod.unpaidCancellation ? "Not applicable" :
            cod.remittance === null ? "Undetermined" : money(cod.remittance)}</Field>
          <Field label="Cumulative amount received">{recordedAmount(order.payoutReceived)}</Field>
          <Field label={cod.balance?.lt(0) ? "Excess remittance" : "Outstanding remittance"}>
            <strong>{cod.unpaidCancellation ? "Not applicable" : cod.balance === null ? "Undetermined" : money(cod.balance.abs())}</strong>
          </Field>
        </dl>
        {cod.review.length > 0 && <ul aria-label="Settlement issues" className="mt-4 space-y-1 rounded-lg bg-amber-50 p-3 font-medium text-amber-900">
          {cod.review.map(issue => <li key={issue}>{issue}</li>)}
        </ul>}
        {cod.editable && order.actualDeliveryCost !== null && <p className="mt-4 text-sm">Delivery {order.deliveryFee.lt(order.actualDeliveryCost) ? "loss" : "margin"} · {money(order.deliveryFee.minus(order.actualDeliveryCost).abs())}</p>}
        {cod.editable && <SettlementForm key={order.settlementRevision} id={order.id} revision={order.settlementRevision} amounts={settlementSnapshot(order)} />}
        {order.settlementHistory.length > 0 && <details className="mt-4"><summary className="cursor-pointer font-semibold">Settlement history</summary>
          <p className="mt-2 text-xs text-gray-600">Edit dates show when figures were recorded. Collection, receipt, and charge dates are unavailable.</p>
          <ol className="mt-2 space-y-3">{order.settlementHistory.map(change => <li key={change.revision}>
            <strong>{change.admin.name}</strong> · Edited <time dateTime={change.createdAt.toISOString()}>{orderDateFormat.format(change.createdAt)} PKT</time>
            {settlementFields.map(field => {
              const before = change.before as Record<string, string | null>;
              const after = change.after as Record<string, string | null>;
              return before[field] !== after[field] && <p key={field}>{settlementLabels[field]} · {before[field] === null ? "Unrecorded" : `${before[field]} PKR`} → {after[field] === null ? "Unrecorded" : `${after[field]} PKR`}</p>;
            })}
          </li>)}</ol>
        </details>}
      </section>}
      {outcomes.length > 0 && <section className={card}>
        <h2 className={heading}>Delivery outcome</h2>
        <OutcomeForm key={order.deliveryRevision} id={order.id} status={order.status} revision={order.deliveryRevision}
          actions={outcomes} deducted={Boolean(order.stockDeductedAt)} />
      </section>}
      <OrderCancellationControl
        orderId={order.id}
        orderNumber={order.orderNumber}
        status={order.status}
        statusLabel={orderStatusLabels[order.status]}
        total={money(order.total)}
        unitsToRestore={order.stockDeductedAt ? units : 0}
        blocked={blocked}
        summary={cancellationSummary}
      />
      {cancellationSummary && (
        <section className={`${card} hidden print:block print:break-inside-avoid`}>
          <h2 className={heading}>Cancellation summary</h2>
          <p>{cancellationSummary}</p>
          {cancellation?.cancellationReason && (
            <p>Reason: {cancellationReasonLabels[cancellation.cancellationReason]}</p>
          )}
          {cancellation?.cancellationNote && <p>{cancellation.cancellationNote}</p>}
        </section>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] print:block print:space-y-3">
        <div className="min-w-0 space-y-5 print:space-y-3">
          <section className={card}>
            <h2 className={heading}>Purchased products</h2>
            <p className="mb-3 text-xs text-gray-600">Item details are from checkout. Images are current catalogue references.</p>
            <ul className="divide-y border-y">
              {order.items.map(item => (
                <li key={item.id} className="grid gap-3 py-4 xl:grid-cols-2 print:break-inside-avoid print:grid-cols-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <ReferenceImage src={item.product.image} />
                    <div className="min-w-0"><p className="font-semibold">{item.productName}</p><p className="text-xs text-gray-600">{item.productSlug}</p></div>
                  </div>
                  <dl className="grid grid-cols-3 items-center gap-2 tabular-nums">
                    <Field label="Quantity">{item.quantity}</Field><Field label="Unit price">{money(item.unitPrice)}</Field><Field label="Line total">{money(item.lineTotal)}</Field>
                  </dl>
                </li>
              ))}
            </ul>
            <p className="mt-4 font-medium">Total units purchased · {units}</p>
          </section>
          <section className={`${card} print:break-inside-avoid`}>
            <h2 className={heading}>Financial summary</h2>
            {!cod && <dl className="mb-4 grid grid-cols-2 gap-3 border-b pb-4">
              <Field label="Payment method">{method}</Field>
              <Field label="Payment status"><StatusBadge kind="payment" status={order.paymentStatus} /></Field>
            </dl>}
            <dl className="space-y-2 tabular-nums">
              {[["Currency", order.currency], ["Subtotal", money(order.subtotal)], ["Delivery fee", money(order.deliveryFee)], ["Total", money(order.total)]].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 last:border-t last:pt-3 last:font-bold"><dt>{label}</dt><dd>{value}</dd></div>
              ))}
            </dl>
            {discrepancies.length > 0 && <p role="alert" className="mt-4 rounded-lg bg-amber-50 p-3 text-amber-900">Review stored amounts. {discrepancies.join(" ")}</p>}
          </section>
        </div>
        <aside className="min-w-0 space-y-5 print:space-y-3">
          <section className={`${card} print:hidden`} aria-labelledby="order-activity">
            <h2 id="order-activity" className={heading}>Order activity <span className="text-xs font-normal text-gray-600">(PKT)</span></h2>
            <ol className="space-y-4 border-l-2 border-green-100 pl-4">
              <li>
                <p className="font-medium">Order placed</p>
                <time className="text-xs text-gray-600" dateTime={order.createdAt.toISOString()}>{orderDateFormat.format(order.createdAt)}</time>
              </li>
              {order.statusHistory.map(event => (
                <li key={event.id}>
                  <p className="font-medium">{orderStatusLabels[event.fromStatus]} → {orderStatusLabels[event.toStatus]}</p>
                  <p className="text-xs text-gray-600">
                    <time dateTime={event.createdAt.toISOString()}>{orderDateFormat.format(event.createdAt)}</time>
                    {event.admin.name && <> · {event.admin.name}</>}
                  </p>
                  {event.attemptReason && <p>Attempt reason (internal) · {event.attemptReason}</p>}
                  {event.redeliveryDate && <p>Scheduled for {event.redeliveryDate} (PKT)</p>}
                  {event.restocked !== null && <p>{event.restocked ? "Complete sellable parcel restocked" : "Received without restocking"}</p>}
                  {event.cancellationReason && (
                    <p className="mt-1 text-xs text-gray-700">Reason: {cancellationReasonLabels[event.cancellationReason]}</p>
                  )}
                  {event.cancellationNote && <p className="mt-1 text-xs text-gray-700">{event.cancellationNote}</p>}
                </li>
              ))}
            </ol>
            {firstRecordedStatus !== "PENDING" && <p className="mt-4 text-xs text-gray-600">Earlier status transitions are unavailable for this order.</p>}
          </section>
          <section className={`${card} print:break-inside-avoid`}>
            <h2 className={heading}>Customer information</h2>
            <dl className="space-y-3">
              <Field label="Full name">{order.customerName}</Field>
              <Field label="Phone"><div className="flex flex-wrap items-center gap-2">{order.customerPhone}<CopyButton label="Copy phone number" value={order.customerPhone} /></div></Field>
              <Field label="Email"><div className="flex flex-wrap items-center gap-2">{order.customerEmail || "Not provided"}{order.customerEmail && <CopyButton label="Copy email address" value={order.customerEmail} />}</div></Field>
            </dl>
          </section>
          <section className={card}>
            <h2 className={heading}>Delivery information</h2>
            <address className="mb-3 whitespace-pre-wrap not-italic">{address}</address>
            <CopyButton label="Copy address" value={address} />
            {!cod?.editable && <DeliveryExpense key={order.actualDeliveryCost?.toString()} id={order.id} fee={order.deliveryFee.toString()} cost={order.actualDeliveryCost?.toString() ?? null}/>}
            {order.deliveryInstructions && <div className="mt-4 border-t pt-3"><h3 className="mb-1 font-medium">Delivery instructions</h3><p className="whitespace-pre-wrap">{order.deliveryInstructions}</p></div>}
          </section>
        </aside>
      </div>
    </>
  );
}
