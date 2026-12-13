"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { settlementFields, settlementLabels } from "@/lib/settlement-fields";

export function SettlementForm({ id, revision, amounts }: {
  id: string; revision: number; amounts: Record<string, string | null>;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [message, setMessage] = useState("");
  const [conflict, setConflict] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch(`/api/admin/orders/${encodeURIComponent(id)}/settlement`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...Object.fromEntries(data), revision }),
      });
      if (!response.ok) {
        setMessage((await response.json()).error);
        setConflict(response.status === 409);
      } else {
        setMessage("Settlement saved.");
        startRefresh(() => router.refresh());
      }
    } catch {
      setMessage("Unable to reach the server. Refresh the order before retrying.");
    } finally {
      setSaving(false);
    }
  }
  return <form onSubmit={save} className="mt-5 space-y-3 print:hidden">
    <p className="text-sm text-gray-600">Enter cumulative PKR totals. Leave unknown amounts blank. Enter zero withheld for a separately billed charge.</p>
    <fieldset disabled={saving || refreshing || conflict} className="grid gap-3 sm:grid-cols-2">
      {settlementFields.map(field => <label key={field} className="text-sm font-medium">{settlementLabels[field]}
        <input type="number" name={field} step="0.01" min="0" max="99999999.99" defaultValue={amounts[field] ?? ""}
          className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2" />
      </label>)}
      <button className="rounded-lg bg-green-800 px-4 py-2 font-semibold text-white disabled:opacity-60">Save settlement</button>
    </fieldset>
    {message && <p role="status">{message}</p>}
    {conflict && <button type="button" onClick={() => window.location.reload()} className="font-semibold text-green-800 underline">Reload order</button>}
  </form>;
}
