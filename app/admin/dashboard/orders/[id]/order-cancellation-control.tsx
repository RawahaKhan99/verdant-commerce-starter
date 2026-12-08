"use client";

import { CircleX, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition, type FormEvent } from "react";
import type { OrderStatus } from "@/app/generated/prisma/enums";
import { cancellationNoteLimit, cancellationReasonLabels } from "@/lib/order-cancellation";

const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800";
const button = `inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-60 ${focus}`;
const secondary = `${button} border border-gray-200 bg-white text-gray-800 hover:bg-gray-50`;
const destructive = `${button} bg-red-700 text-white hover:bg-red-800`;
const field = `mt-1 block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm ${focus}`;

export default function OrderCancellationControl({ orderId, orderNumber, status, statusLabel, total, unitsToRestore, blocked, summary }: {
  orderId: string;
  orderNumber: string;
  status: OrderStatus;
  statusLabel: string;
  total: string;
  unitsToRestore: number;
  blocked?: string;
  summary?: string;
}) {
  const router = useRouter();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const submitting = useRef(false);
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const busy = loading || refreshing;

  function dismiss() {
    dialog.current?.close();
    trigger.current?.focus();
  }

  async function cancelOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blocked || busy || submitting.current || conflict) return;
    const data = new FormData(event.currentTarget);
    submitting.current = true;
    setLoading(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}/cancel`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedStatus: status, reason, note: data.get("note") ?? undefined }),
      });
      if (!response.ok) {
        const result: { error?: string; code?: string } | null = await response.json().catch(() => null);
        if (result?.code === "STALE_STATUS") {
          setConflict(true);
          dialog.current?.close();
          heading.current?.focus();
        } else {
          setError(result?.error || "Unable to cancel the order.");
        }
        return;
      }

      setNotice("Order cancelled successfully.");
      dialog.current?.close();
      heading.current?.focus();
      startRefresh(() => router.refresh());
    } catch {
      setError("Unable to reach the server. Refresh the order before trying again.");
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  }

  return (
    <section className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm sm:p-6 print:hidden" aria-labelledby={id}>
      <h2 id={id} ref={heading} tabIndex={-1} className="text-lg font-semibold text-gray-800">Order Cancellation</h2>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-gray-600">{summary ?? blocked ?? (unitsToRestore > 0
          ? "Cancel this order and return its purchased units to stock."
          : "This order can be cancelled without a stock adjustment because its checkout deduction is unverified.")}</p>
        {!blocked && !conflict && (
          <button ref={trigger} type="button" disabled={busy} className={destructive} onClick={() => {
            setReason("");
            setError("");
            dialog.current?.showModal();
            keep.current?.focus();
          }}>
            <CircleX size={16} aria-hidden="true" /> Cancel Order
          </button>
        )}
      </div>
      {conflict && (
        <div className="mt-4 rounded-lg bg-amber-50 p-3 text-amber-900">
          <p role="alert">The order changed. Refresh before cancelling.</p>
          <button type="button" className={`${secondary} mt-2`} disabled={busy} onClick={() => {
            startRefresh(() => router.refresh());
            setConflict(false);
          }}>Refresh order</button>
        </div>
      )}
      <p role="status" className={notice || refreshing ? "mt-3 font-medium text-green-800" : "sr-only"}>
        {refreshing ? "Refreshing order…" : notice}
      </p>
      {!blocked && (
        <dialog ref={dialog} aria-labelledby={`${id}-title`} aria-describedby={`${id}-warning`}
          onCancel={event => {
            event.preventDefault();
            if (!submitting.current) dismiss();
          }}
          className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 text-left text-gray-800 shadow-2xl backdrop:bg-slate-950/60"
        >
          <h3 id={`${id}-title`} className="text-xl font-bold">Cancel order?</h3>
          <dl className="mt-4 grid grid-cols-2 gap-3 [overflow-wrap:anywhere]">
            <div><dt className="text-xs text-gray-600">Order number</dt><dd className="font-semibold">{orderNumber}</dd></div>
            <div><dt className="text-xs text-gray-600">Current status</dt><dd className="font-semibold">{statusLabel}</dd></div>
            <div><dt className="text-xs text-gray-600">Order total</dt><dd className="font-semibold">{total}</dd></div>
            <div><dt className="text-xs text-gray-600">Units to restore</dt><dd className="font-semibold">{unitsToRestore.toLocaleString("en-PK")}</dd></div>
          </dl>
          <p id={`${id}-warning`} className="mt-4 rounded-lg bg-red-50 p-3 text-red-800">
            {unitsToRestore > 0 ? "Cancellation is permanent. Purchased units will be returned to stock."
              : "Cancellation is permanent. The current stock quantity will be kept."}
          </p>
          <form className="mt-4" onSubmit={cancelOrder}>
            <fieldset disabled={loading} className="space-y-3">
              <div>
                <label htmlFor={`${id}-reason`} className="font-medium">Cancellation reason</label>
                <select id={`${id}-reason`} required value={reason} onChange={event => setReason(event.target.value)} className={field}>
                  <option value="">Choose a reason</option>
                  {Object.entries(cancellationReasonLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </div>
              {reason === "OTHER" && (
                <div>
                  <label htmlFor={`${id}-note`} className="font-medium">Short explanation</label>
                  <input id={`${id}-note`} name="note" required maxLength={cancellationNoteLimit} aria-describedby={`${id}-note-help`} className={field} />
                  <p id={`${id}-note-help`} className="mt-1 text-xs text-gray-600">Keep this brief and leave out customer contact details.</p>
                </div>
              )}
            </fieldset>
            {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-red-700">{error}</p>}
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button ref={keep} type="button" disabled={loading} onClick={dismiss} className={secondary}>Keep Order</button>
              <button type="submit" disabled={busy} className={destructive}>
                {loading && <Loader2 className="motion-safe:animate-spin" size={16} aria-hidden="true" />}
                {loading ? "Cancelling…" : "Confirm Cancellation"}
              </button>
            </div>
            <p className="sr-only" role="status">{loading ? "Cancelling order" : ""}</p>
          </form>
        </dialog>
      )}
    </section>
  );
}
