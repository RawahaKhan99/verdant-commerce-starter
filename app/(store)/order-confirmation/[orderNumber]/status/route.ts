import { NextRequest, NextResponse } from "next/server";
import { hasTrackingAccess, trackingCookie } from "@/lib/customer-order-access";
import { logCustomerOrderError, readCustomerOrder } from "@/lib/customer-order-query";
import type { TrackingSnapshot } from "@/lib/customer-order-tracking";

export const dynamic = "force-dynamic";

const windowMs = 60_000;
const requestLimit = 10;
const buckets = new Map<string, { expires: number; hits: number }>();

function retryAfter(orderNumber: string) {
  const now = Date.now();
  const bucket = buckets.get(orderNumber);
  if (bucket && bucket.expires > now) {
    if (bucket.hits >= requestLimit) return Math.ceil((bucket.expires - now) / 1000);
    bucket.hits += 1;
    return 0;
  }
  if (buckets.size >= 2048) {
    for (const [key, entry] of buckets) {
      if (entry.expires <= now) buckets.delete(key);
    }
    if (buckets.size >= 2048) return 60;
  }
  buckets.set(orderNumber, { expires: now + windowMs, hits: 1 });
  return 0;
}

function json(body: TrackingSnapshot | { error: string }, status = 200, wait = 0) {
  const headers = new Headers({ "Cache-Control": "private, no-store" });
  if (wait) headers.set("Retry-After", String(wait));
  return NextResponse.json(body, { status, headers });
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ orderNumber: string }> }) {
  const { orderNumber } = await params;
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site" || fetchSite === "same-site" ||
      !hasTrackingAccess(orderNumber, request.cookies.get(trackingCookie)?.value)) {
    return json({ error: "Order tracking is unavailable." }, 404);
  }

  const wait = retryAfter(orderNumber);
  if (wait) return json({ error: "Too many refreshes. Please try again shortly." }, 429, wait);

  try {
    const order = await readCustomerOrder(orderNumber);
    if (!order) return json({ error: "Order tracking is unavailable." }, 404);
    return json({ status: order.status, paymentStatus: order.paymentStatus, timestamps: order.timestamps, delivery: order.delivery, shipmentUpdates: order.shipmentUpdates });
  } catch (error) {
    logCustomerOrderError(error);
    return json({ error: "Unable to refresh order status. Please try again shortly." }, 503);
  }
}
