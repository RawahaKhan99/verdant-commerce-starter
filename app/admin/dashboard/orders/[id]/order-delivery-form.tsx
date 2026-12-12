"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition, type FormEvent } from "react";
import { deliveryFieldLimits, type DeliveryDetails, type DeliveryFieldErrors } from "@/lib/order-delivery";

export default function OrderDeliveryForm({ orderId, expectedDelivery }: {
  orderId: string;
  expectedDelivery?: DeliveryDetails;
}) {
  const router = useRouter();
  const id = useId();
  const saving = useRef(false);
  const [pending, setPending] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [conflict, setConflict] = useState(false);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<DeliveryFieldErrors>({});
  const busy = pending || refreshing;
  const editing = expectedDelivery !== undefined;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current || busy || conflict) return;
    const values = new FormData(event.currentTarget);
    const delivery = { courierName: values.get("courierName"), trackingNumber: values.get("trackingNumber") };
    const body = editing ? { delivery, expectedDelivery } : {
      expectedStatus: "PROCESSING", nextStatus: "SHIPPED", delivery,
    };
    saving.current = true;
    setPending(true);
    setErrors({});
    setMessage("");

    try {
      const response = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}/${editing ? "delivery" : "status"}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const result: { error?: string; fieldErrors?: DeliveryFieldErrors } | null = await response.json().catch(() => null);
        setErrors(result?.fieldErrors ?? {});
        setMessage(result?.error || "Unable to save delivery details. Try again.");
        if (response.status === 409) setConflict(true);
        return;
      }
      startRefresh(() => router.refresh());
    } catch {
      setMessage("Unable to reach the server. Try again.");
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-3 print:hidden">
      <p id={`${id}-help`} className="text-sm text-gray-600">
        Tracking is optional. Enter a courier name if you provide a tracking number.
      </p>
      <fieldset className="grid gap-4 sm:grid-cols-2" disabled={busy || conflict} aria-describedby={`${id}-help`}>
        {(["courierName", "trackingNumber"] as const).map(field => {
          const inputId = `${id}-${field}`;
          return (
            <div key={field}>
              <label htmlFor={inputId} className="mb-1 block font-medium">
                {field === "courierName" ? "Courier name" : "Tracking number"}
              </label>
              <input id={inputId} name={field} type="text" defaultValue={expectedDelivery?.[field] ?? ""}
                maxLength={deliveryFieldLimits[field]} aria-invalid={Boolean(errors[field])}
                aria-describedby={errors[field] ? `${inputId}-error` : undefined}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 focus-visible:outline-green-800" />
              {errors[field] && <p id={`${inputId}-error`} className="mt-1 text-red-700">{errors[field]}</p>}
            </div>
          );
        })}
      </fieldset>
      {message && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-900">{message}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy || conflict}
          className="rounded-lg bg-green-800 px-4 py-2.5 font-semibold text-white hover:bg-green-900 focus-visible:outline-green-800 disabled:opacity-60">
          {busy ? "Saving…" : editing ? "Save delivery details" : "Mark as shipped"}
        </button>
        {conflict && message && (
          <button type="button" disabled={busy} className="rounded-lg border border-gray-200 px-4 py-2.5 font-semibold"
            onClick={() => window.location.reload()}>Refresh order</button>
        )}
      </div>
    </form>
  );
}
