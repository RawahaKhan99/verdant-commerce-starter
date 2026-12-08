import { createHmac, timingSafeEqual } from "node:crypto";

export const trackingCookie = "verdant-order-access";
export const latestOrderCookie = "verdant-latest-order";
export const trackingRoot = "/order-confirmation";
export const trackingMaxAge = 90 * 24 * 60 * 60;

export function isTrackingOrderNumber(value: string) {
  return /^VC-[A-Z0-9]{1,16}-[A-F0-9]{8}$/.test(value);
}

function signature(orderNumber: string, expiry: string, secret: string) {
  return createHmac("sha256", secret).update(`verdant:guest-order:v1:${orderNumber}:${expiry}`).digest("base64url");
}

export function createTrackingAccess(orderNumber: string) {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("Missing order tracking signing secret");
  const expiry = String(Math.floor(Date.now() / 1000) + trackingMaxAge);
  return `${expiry}.${signature(orderNumber, expiry, secret)}`;
}

export function hasTrackingAccess(orderNumber: string, token: string | undefined) {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret || !isTrackingOrderNumber(orderNumber) || !token || token.length > 60) return false;
  const match = /^(\d{1,12})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!match || Number(match[1]) <= Math.floor(Date.now() / 1000)) return false;
  return timingSafeEqual(Buffer.from(match[2]), Buffer.from(signature(orderNumber, match[1], secret)));
}
