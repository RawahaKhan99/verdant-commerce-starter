"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition, type ReactNode } from "react";
import type { OrderStatus } from "@/app/generated/prisma/enums";

const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800";
const button = `inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-60 ${focus}`;
const primary = `${button} bg-green-800 text-white hover:bg-green-900`;
const secondary = `${button} border border-gray-200 bg-white text-gray-800 hover:bg-gray-50`;

type Action = {
  next: OrderStatus;
  nextLabel: string;
  label: string;
  description: string;
  warning?: string;
};

export default function OrderStatusControl({ orderId, orderNumber, status, statusLabel, badge, action, revision }: {
  orderId: string;
  orderNumber: string;
  status: OrderStatus;
  revision: number;
  statusLabel: string;
  badge: ReactNode;
  action?: Action;
}) {
  const router = useRouter();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const submitting = useRef(false);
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

  async function advance() {
    if (!action || submitting.current || busy || conflict) return;
    submitting.current = true;
    setLoading(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedStatus: status, nextStatus: action.next, revision }),
      });
      if (!response.ok) {
        const result: { error?: string; code?: string } | null = await response.json().catch(() => null);
        if (result?.code === "STALE_STATUS") {
          setConflict(true);
          dialog.current?.close();
          heading.current?.focus();
        } else {
          setError(result?.error || "Unable to update the order status.");
        }
        return;
      }

      setNotice(`Order advanced to ${action.nextLabel}.`);
      dialog.current?.close();
      heading.current?.focus();
      startRefresh(() => router.refresh());
    } catch {
      setError("Unable to reach the server. Try again.");
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  }

  return (
    <section className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm sm:p-6 print:hidden" aria-labelledby={id}>
      <h2 id={id} ref={heading} tabIndex={-1} className="text-lg font-semibold text-gray-800">Order Status Management</h2>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-gray-600">Current status</span>{badge}
      </div>
      {action ? (
        <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="flex flex-wrap items-center gap-2 font-semibold text-gray-800">
              Next status <ArrowRight aria-hidden="true" size={15} /> {action.nextLabel}
            </p>
            <p className="mt-1 text-gray-600">{action.description}</p>
          </div>
          {!conflict && (
            <button ref={trigger} type="button" className={primary} disabled={busy} onClick={() => {
              setError("");
              dialog.current?.showModal();
              cancel.current?.focus();
            }}>
              {action.label}
            </button>
          )}
        </div>
      ) : (
        <p className="mt-3 text-gray-600">{statusLabel} is a final order status.</p>
      )}
      {conflict && (
        <div className="mt-4 rounded-lg bg-amber-50 p-3 text-amber-900">
          <p role="alert">The order status changed. Refresh to see the current status.</p>
          <button type="button" className={`${secondary} mt-2`} disabled={busy} onClick={() => {
            startRefresh(() => router.refresh());
            setConflict(false);
          }}>Refresh order</button>
        </div>
      )}
      <p role="status" className={notice || refreshing ? "mt-3 font-medium text-green-800" : "sr-only"}>
        {refreshing ? "Refreshing order…" : notice}
      </p>
      {action && (
        <dialog
          ref={dialog} aria-labelledby={`${id}-confirm`} aria-describedby={`${id}-description`}
          onCancel={event => {
            event.preventDefault();
            if (!submitting.current) dismiss();
          }}
          className="w-[calc(100%-2rem)] max-w-md rounded-2xl border border-gray-200 bg-white p-6 text-left text-gray-800 shadow-2xl backdrop:bg-slate-950/60"
        >
          <h3 id={`${id}-confirm`} className="text-xl font-bold">{action.label}?</h3>
          <div id={`${id}-description`} className="mt-3 space-y-2 [overflow-wrap:anywhere]">
            <p>Order <strong>{orderNumber}</strong></p>
            <p><strong>{statusLabel}</strong> → <strong>{action.nextLabel}</strong></p>
            <p className="text-gray-600">{action.description}</p>
            {action.warning && <p className="rounded-lg bg-amber-50 p-3 text-amber-900">{action.warning}</p>}
          </div>
          {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-red-700">{error}</p>}
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button ref={cancel} type="button" disabled={loading} className={secondary} onClick={dismiss}>Cancel</button>
            <button type="button" className={primary} disabled={busy} onClick={advance}>
              {loading && <Loader2 className="animate-spin motion-reduce:animate-none" size={16} aria-hidden="true" />}
              {loading ? "Updating…" : "Confirm"}
            </button>
          </div>
        </dialog>
      )}
    </section>
  );
}
