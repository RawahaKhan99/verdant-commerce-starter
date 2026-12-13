"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition, type FormEvent } from "react";
import { deliveryFieldLimits, type DeliveryDetails, type DeliveryFieldErrors } from "@/lib/order-delivery";

type FormErrors = DeliveryFieldErrors & { handoverTime?: string };

export default function OrderDeliveryForm({ orderId, expectedDelivery, providerRequired = true }: {
  orderId: string;
  expectedDelivery?: DeliveryDetails;
  providerRequired?: boolean;
}) {
  const router = useRouter();
  const id = useId();
  const saving = useRef(false);
  const [pending, setPending] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [conflict, setConflict] = useState(false);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const busy = pending || refreshing;
  const editing = expectedDelivery !== undefined;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current || busy || conflict) return;
    const values = new FormData(event.currentTarget);
    const delivery = { courierName: values.get("courierName"), trackingNumber: values.get("trackingNumber"), trackingUrl: values.get("trackingUrl") };
    const body = editing ? { delivery, expectedDelivery } : {
      expectedStatus: "PROCESSING", nextStatus: "SHIPPED", delivery,
      handoverTime: values.get("handoverTime") || undefined,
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
        const result: { error?: string; fieldErrors?: FormErrors } | null = await response.json().catch(() => null);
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
        {editing ? "Update the provider or reference for this shipment." : "Enter the courier or rider who took the parcel. Saving marks the order as shipped."}
      </p>
      <fieldset className="grid gap-4 sm:grid-cols-2" disabled={busy || conflict} aria-describedby={`${id}-help`}>
        {(["courierName", "trackingNumber", "trackingUrl"] as const).map(field => {
          const inputId = `${id}-${field}`;
          return (
            <div key={field}>
              <label htmlFor={inputId} className="mb-1 block font-medium">
                {field === "courierName" ? "Delivery provider" : field === "trackingUrl" ? "Customer tracking URL (optional)" : "Booking or tracking reference (optional)"}
              </label>
              <input id={inputId} name={field} type={field === "trackingUrl" ? "url" : "text"} defaultValue={expectedDelivery?.[field] ?? ""}
                required={field === "courierName" && providerRequired} maxLength={deliveryFieldLimits[field]} aria-invalid={Boolean(errors[field])}
                aria-describedby={errors[field] ? `${inputId}-error` : undefined}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 focus-visible:outline-green-800" />
              {errors[field] && <p id={`${inputId}-error`} className="mt-1 text-red-700">{errors[field]}</p>}
            </div>
          );
        })}
        {!editing && <div>
          <label htmlFor={`${id}-time`} className="mb-1 block font-medium">Handover time (PKT)</label>
          <input id={`${id}-time`} name="handoverTime" type="datetime-local"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 focus-visible:outline-green-800"
            aria-invalid={Boolean(errors.handoverTime)} aria-describedby={`${id}-time-help`} />
          <p id={`${id}-time-help`} className="mt-1 text-sm text-gray-600">
            {errors.handoverTime || "Leave blank to use the current time."}
          </p>
        </div>}
      </fieldset>
      {message && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-900">{message}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy || conflict}
          className="rounded-lg bg-green-800 px-4 py-2.5 font-semibold text-white hover:bg-green-900 focus-visible:outline-green-800 disabled:opacity-60">
          {busy ? "Saving…" : editing ? "Save delivery details" : "Record dispatch"}
        </button>
        {conflict && message && (
          <button type="button" disabled={busy} className="rounded-lg border border-gray-200 px-4 py-2.5 font-semibold"
            onClick={() => window.location.reload()}>Refresh order</button>
        )}
      </div>
    </form>
  );
}
