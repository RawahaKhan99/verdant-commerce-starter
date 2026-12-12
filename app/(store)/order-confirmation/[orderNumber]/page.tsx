import { formatPrice } from "@/lib/format-price";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { ArrowRight, PackageCheck } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { hasTrackingAccess, trackingCookie } from "@/lib/customer-order-access";
import { logCustomerOrderError, readCustomerOrder } from "@/lib/customer-order-query";
import TrackingUnavailable from "../tracking-unavailable";
import OrderTracking from "./order-tracking";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ orderNumber: string }>;
  searchParams: Promise<{ placed?: string | string[] }>;
};

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const [{ orderNumber }, { placed }, jar] = await Promise.all([params, searchParams, cookies()]);
  return {
    title: placed === "1" && hasTrackingAccess(orderNumber, jar.get(trackingCookie)?.value)
      ? "Order Confirmed"
      : "Track Your Order",
  };
}

export default async function OrderConfirmationPage({ params, searchParams }: PageProps) {
  const [{ orderNumber }, { placed }, jar] = await Promise.all([params, searchParams, cookies()]);
  if (!hasTrackingAccess(orderNumber, jar.get(trackingCookie)?.value)) return <TrackingUnavailable />;

  const order = await readCustomerOrder(orderNumber).catch(error => {
    logCustomerOrderError(error);
    return undefined;
  });
  if (order === null) return <TrackingUnavailable />;
  if (order === undefined) {
    return (
      <main id="main-content" className="container max-w-xl py-14 sm:py-20">
        <h1 className="text-2xl font-bold text-[#174b35]">Unable to load order status</h1>
        <p className="mt-3 text-sm text-gray-700">Your order status is temporarily unavailable.</p>
        <a className="button-secondary mt-5" href={`/order-confirmation/${orderNumber}`}>Try Again</a>
      </main>
    );
  }

  const justPlaced = placed === "1" && order.status === "PENDING";
  return (
    <main id="main-content" className="container max-w-4xl space-y-5 py-8 sm:py-14">
      <header className="flex flex-col gap-4 rounded-2xl border border-green-100 bg-[#f0f7f0] p-5 sm:flex-row sm:items-start sm:p-8">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-white text-[#174b35]">
          <PackageCheck size={24} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-[#174b35] sm:text-3xl">{justPlaced ? "Order placed" : "Track your order"}</h1>
          {justPlaced && <p className="mt-2 text-sm text-gray-700">Thank you for shopping with Verdant Commerce.</p>}
          <p className="mt-4 text-xs font-medium text-gray-700">Order number</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
            <strong className="break-all text-lg text-[#174b35]">{orderNumber}</strong>
            <CopyButton label="Copy order number" value={orderNumber} />
          </div>
        </div>
      </header>
      <section className="rounded-xl border p-5">
        <p>Subtotal · {formatPrice(order.subtotal, 2)}</p>
        <p>Delivery · {formatPrice(order.deliveryFee, 2)}</p>
        <strong>Order total · {formatPrice(order.total, 2)}</strong>
      </section>
      <OrderTracking key={orderNumber} orderNumber={orderNumber} initial={order} />
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm leading-relaxed text-gray-700">
          Bookmark this page to return in this browser, or choose <strong>Track latest order</strong> in the footer.
        </p>
        <Link href="/products" className="button-primary w-full shrink-0 !text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800 motion-reduce:!transform-none motion-reduce:!transition-none sm:w-auto">
          Continue Shopping <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </main>
  );
}
