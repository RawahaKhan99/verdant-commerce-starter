import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isTrackingOrderNumber, latestOrderCookie, trackingRoot } from "@/lib/customer-order-access";
import TrackingUnavailable from "./tracking-unavailable";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Track Your Order" };

export default async function LatestOrderPage() {
  const orderNumber = (await cookies()).get(latestOrderCookie)?.value;
  if (orderNumber && isTrackingOrderNumber(orderNumber)) redirect(`${trackingRoot}/${orderNumber}`);
  return <TrackingUnavailable />;
}
