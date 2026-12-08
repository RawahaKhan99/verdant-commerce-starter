import { NextResponse } from "next/server";

export { isAdminMutationOriginAllowed as isOrderMutationOriginAllowed } from "@/lib/admin-mutation-origin";

export function orderMutationError(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export function staleOrderResponse() {
  return NextResponse.json({ error: "The order changed. Refresh to see the current order.", code: "STALE_STATUS" }, { status: 409 });
}
