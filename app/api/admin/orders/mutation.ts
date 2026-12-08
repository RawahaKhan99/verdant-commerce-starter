import { NextRequest, NextResponse } from "next/server";

export function isOrderMutationOriginAllowed(request: NextRequest) {
  const origin = request.headers.get("origin");
  const authUrl = process.env.AUTH_URL || process.env.NEXTAUTH_URL;
  // Next may use the server's bind address in nextUrl, even for a browser request.
  const host = request.headers.get("host");
  const appUrl = authUrl || (host ? `${request.nextUrl.protocol}//${host}` : request.nextUrl.origin);
  return request.headers.get("sec-fetch-site") !== "cross-site" &&
    (origin === null || origin === URL.parse(appUrl)?.origin);
}

export function orderMutationError(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export function staleOrderResponse() {
  return NextResponse.json({ error: "The order changed. Refresh to see the current order.", code: "STALE_STATUS" }, { status: 409 });
}
