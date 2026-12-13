"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import type { OrderStatus } from "@/app/generated/prisma/enums";
import { outcomeActions, type DeliveryOutcome } from "@/lib/delivery-outcome";

export default function OutcomeForm({ id, status, revision, actions, deducted }: {
  id: string; status: OrderStatus; revision: number; actions: DeliveryOutcome[]; deducted: boolean;
}) {
  const router = useRouter();
  const [action, setAction] = useState<DeliveryOutcome>(actions[0]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, startRefresh] = useTransition();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setMessage("");
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/orders/${encodeURIComponent(id)}/status`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedStatus: status, nextStatus: action, revision,
          ...(action === "ATTEMPT_FAILED" && { reason: fields.get("reason") }),
          ...(action === "REDELIVERY_SCHEDULED" && { redeliveryDate: fields.get("redeliveryDate") }),
          ...(action === "RETURNED" && { restock: fields.get("restock") === "yes" }),
        }),
      });
      if (!response.ok) {
        const result = await response.json();
        setMessage(result.error || "Unable to record delivery outcome.");
      }
      if (response.ok || response.status === 409) startRefresh(() => router.refresh());
    } catch {
      setMessage("Unable to reach the server. Refresh the order before retrying.");
    } finally {
      setBusy(false);
    }
  }

  const input = "mt-1 block w-full rounded-lg border border-gray-300 p-2";
  return <form onSubmit={submit} className="max-w-lg print:hidden">
    <fieldset className="space-y-4" disabled={busy || refreshing}>
      {actions.length > 1 && <label className="block">Action
        <select className={input} value={action} onChange={e => { setAction(e.target.value as DeliveryOutcome); setMessage(""); }}>
          {actions.map(value => <option value={value} key={value}>{outcomeActions[value]}</option>)}
        </select>
      </label>}
      {action === "ATTEMPT_FAILED" && <label className="block">Reason for failed attempt (admin only)
        <input className={input} required name="reason" maxLength={240} />
      </label>}
      {action === "REDELIVERY_SCHEDULED" && <label className="block">Redelivery date (Pakistan time)
        <input className={input} required name="redeliveryDate" type="date" />
      </label>}
      {action === "RETURNED" && <label className="block">Inventory decision for the parcel physically received
        <select className={input} required name="restock" defaultValue="">
          <option value="" disabled>Choose an inventory decision</option>
          <option value="no">Receive without restocking</option>
          <option value="yes" disabled={!deducted}>Complete parcel received in sellable condition — restock all units</option>
        </select>
        {!deducted && <span className="text-sm text-gray-600">This order has no recorded stock deduction.</span>}
      </label>}
      <button className="rounded-lg bg-green-800 px-4 py-2 font-semibold text-white disabled:opacity-60">
        {busy || refreshing ? "Saving…" : outcomeActions[action]}
      </button>
    </fieldset>
    {message && <p role="alert" className="mt-2 text-amber-900">{message}</p>}
  </form>;
}
