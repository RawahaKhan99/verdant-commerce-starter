"use client";

import { Check, CircleCheck, ClipboardCheck, Clock, Package, RefreshCw, Truck, XCircle } from "lucide-react";
import type { OrderStatus } from "@/app/generated/prisma/enums";
import { isDeliveryOutcome } from "@/lib/delivery-outcome";
import { CopyButton } from "@/components/copy-button";
import { orderDateFormat, orderStatusLabels, paymentMethodLabels, StatusBadge } from "@/components/order-presentation";
import { fulfillmentStages, isFinalOrderStatus, type CustomerOrder, type TrackingSnapshot } from "@/lib/customer-order-tracking";
import { useOrderStatus } from "./use-order-status";

const description: Record<OrderStatus, string> = {
  PENDING: "We’ve received your order and will review it before preparing it.",
  CONFIRMED: "We’ve accepted your order and will begin preparing your items.",
  PROCESSING: "We’re getting your items ready for shipment.",
  SHIPPED: "Your order has shipped and is on its way.",
  DELIVERED: "Your order has been marked as delivered.",
  ATTEMPT_FAILED: "The latest delivery attempt was unsuccessful.",
  REDELIVERY_SCHEDULED: "Another delivery has been scheduled.",
  RETURN_IN_TRANSIT: "Your parcel is on its way back to the sender.",
  RETURNED: "The sender has received the returned parcel.",
  CANCELLED: "Your order was cancelled and won’t be delivered.",
};

const icons = { PENDING: Clock, CONFIRMED: ClipboardCheck, PROCESSING: Package, SHIPPED: Truck, DELIVERED: CircleCheck };
const card = "rounded-2xl border border-green-100 bg-white p-5 sm:p-7";

function StageTime({ value }: { value?: string }) {
  return value ? (
    <time className="block text-xs leading-relaxed text-gray-600" dateTime={value}>
      {orderDateFormat.format(new Date(value))} PKT
    </time>
  ) : null;
}

function FulfillmentTimeline({ status, timestamps, shipmentUpdates }: TrackingSnapshot) {
  const final = isFinalOrderStatus(status);
  if (status === "CANCELLED") {
    return (
      <div className="mt-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-900">
        <XCircle className="mt-0.5 shrink-0" size={21} aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold">Order cancelled</p>
          <StageTime value={timestamps.CANCELLED} />
          {!timestamps.CANCELLED && <p className="mt-1 text-xs">The cancellation time is unavailable.</p>}
        </div>
      </div>
    );
  }

  if (shipmentUpdates?.length || isDeliveryOutcome(status)) {
    return <ol aria-label="Shipment updates" className="mt-5 space-y-3 border-l-2 border-green-200 pl-4">
      <li>Dispatched<StageTime value={timestamps.SHIPPED} /></li>
      {shipmentUpdates?.map((event, index) => <li key={index}>{orderStatusLabels[event.status]}
        {event.redeliveryDate && <span> for {event.redeliveryDate} (PKT)</span>}
        <StageTime value={event.at} />
      </li>)}
      {status === "DELIVERED" && <li>Delivered<StageTime value={timestamps.DELIVERED} /></li>}
    </ol>;
  }
  const current = fulfillmentStages.indexOf(status);
  const missingTimes = fulfillmentStages.slice(0, current + 1).some(stage => !timestamps[stage]);
  return (
    <>
      <ol aria-label="Fulfillment progress" className="mt-6 sm:grid sm:grid-cols-5">
        {fulfillmentStages.map((stage, index) => {
          const completed = final || index < current;
          const active = !final && index === current;
          const Icon = final && stage === "DELIVERED" ? CircleCheck : completed ? Check : icons[stage];
          const markerStyle = completed
            ? "border-[#174b35] bg-[#174b35] text-white"
            : active
              ? "border-[#2f7651] bg-[#edf5ee] text-[#174b35] ring-4 ring-green-100"
              : "border-gray-200 bg-gray-50 text-gray-500";
          return (
            <li key={stage} aria-current={index === current ? "step" : undefined}
              className="relative flex min-w-0 items-start gap-4 pb-5 last:pb-0 sm:flex-col sm:items-center sm:gap-2 sm:px-1 sm:pb-0 sm:text-center">
              {index !== fulfillmentStages.length - 1 && (
                <span aria-hidden="true" className="absolute bottom-[-1px] left-[19px] top-5 w-0.5 bg-gray-200 sm:bottom-auto sm:left-1/2 sm:h-0.5 sm:w-full">
                  <span className={`block h-full w-full origin-top bg-[#2f7651] motion-safe:transition-transform motion-safe:duration-500 sm:origin-left ${index < current ? "scale-100" : "scale-y-0 sm:scale-x-0 sm:scale-y-100"}`} />
                </span>
              )}
              <span className={`relative grid size-10 shrink-0 place-items-center rounded-full border motion-safe:transition-colors motion-safe:duration-500 ${markerStyle}`}>
                {active && <span aria-hidden="true" className="absolute inset-0 rounded-full border border-green-500 motion-safe:animate-[ping_2.8s_ease-out_2] motion-reduce:hidden" />}
                <Icon size={19} aria-hidden="true" />
              </span>
              <div className="min-w-0 pt-0.5">
                <p className={`text-sm font-semibold ${completed || active ? "text-[#174b35]" : "text-gray-600"}`}>
                  {orderStatusLabels[stage]}
                  <span className="sr-only">{completed ? " completed" : active ? " current stage" : " upcoming"}</span>
                </p>
                {(completed || active) && <StageTime value={timestamps[stage]} />}
              </div>
            </li>
          );
        })}
      </ol>
      {missingTimes && <p className="mt-4 text-xs text-gray-600">Some stage times are unavailable in this order’s history.</p>}
    </>
  );
}

export default function OrderTracking({ orderNumber, initial }: { orderNumber: string; initial: CustomerOrder }) {
  const { snapshot, refreshing, feedback, unavailable, refresh } = useOrderStatus(orderNumber, initial);
  const { status, paymentStatus, delivery } = snapshot;
  const final = isFinalOrderStatus(status);
  return (
    <>
      <section className={card} aria-labelledby="fulfillment-heading">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="fulfillment-heading" className="text-lg font-bold text-[#174b35]">Fulfillment status</h2>
          <StatusBadge kind="order" status={status} />
        </div>
        <p className="mt-2 text-sm leading-relaxed text-gray-700">{description[status]}</p>
        <FulfillmentTimeline {...snapshot} />
        {delivery && (
          <dl className="mt-5 grid gap-3 rounded-xl bg-[#f0f7f0] p-4 text-sm sm:grid-cols-2 [overflow-wrap:anywhere]">
            {delivery.courierName && (
              <div><dt className="text-gray-600">Courier</dt><dd className="mt-1 font-medium">{delivery.courierName}</dd></div>
            )}
            {delivery.trackingNumber && (
              <div>
                <dt className="text-gray-600">Tracking number</dt>
                <dd className="mt-1 flex flex-wrap items-center gap-2 font-medium">
                  {delivery.trackingNumber}
                  <CopyButton label="Copy tracking number" value={delivery.trackingNumber} />
                </dd>
              </div>
            )}
            {delivery.trackingUrl && <div><dt className="text-gray-600">Courier tracking</dt>
              <dd><a className="font-medium text-green-800 underline" href={delivery.trackingUrl}
                rel="noreferrer" referrerPolicy="no-referrer">Track with delivery provider</a></dd>
            </div>}
          </dl>
        )}
        <div className="mt-5 border-t border-gray-100 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-xs text-gray-700">
              <span aria-hidden="true" className={`size-2 rounded-full ${!final && !unavailable ? "bg-[#2f7651]" : "bg-gray-400"}`} />
              {unavailable ? "Automatic updates unavailable" : final ? "Final order status" : "Updates automatically while this tab is visible"}
            </p>
            {!unavailable && (
              <button type="button" onClick={refresh} disabled={refreshing}
                className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-gray-200 px-3 text-sm font-medium text-[#174b35] hover:bg-green-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800 disabled:opacity-60">
                <RefreshCw className={refreshing ? "motion-safe:animate-spin" : ""} size={14} aria-hidden="true" />
                {refreshing ? "Refreshing…" : "Refresh Status"}
              </button>
            )}
          </div>
          <p role="status" className={`text-xs leading-relaxed empty:mt-0 ${feedback.error ? "mt-2 text-amber-900" : "mt-2 text-[#174b35]"}`}>{feedback.message}</p>
        </div>
      </section>
      <section className={card} aria-labelledby="payment-heading">
        <h2 id="payment-heading" className="text-lg font-bold text-[#174b35]">Payment</h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="mb-1 text-gray-600">Payment method</dt>
            <dd className="font-medium">{paymentMethodLabels[initial.paymentMethod]}</dd>
          </div>
          <div>
            <dt className="mb-1 text-gray-600">Payment status</dt>
            <dd><StatusBadge kind="payment" status={paymentStatus} /></dd>
          </div>
        </dl>
      </section>
    </>
  );
}
