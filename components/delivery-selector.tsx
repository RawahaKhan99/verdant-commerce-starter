"use client";

import { useEffect, useState } from "react";
import { formatPrice } from "@/lib/format-price";

type Zone = { id: string; city: string; area: string; province: string; feePaisa: number };

export function useDelivery() {
  const [zones, setZones] = useState<Zone[]>([]);
  const [id, setId] = useState("");
  const [message, setMessage] = useState("Checking coverage…");

  useEffect(() => {
    const controller = new AbortController();
    try { setId(sessionStorage.getItem("deliveryZone") ?? ""); } catch {}
    fetch("/api/delivery-rates", { cache: "no-store", signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw Error();
        const list: Zone[] = await response.json();
        setZones(list);
        setMessage(list.length ? "" : "Delivery is currently unavailable.");
      })
      .catch(() => {
        if (!controller.signal.aborted) setMessage("Unable to check delivery. Reload to retry.");
      });
    return () => controller.abort();
  }, []);

  const selected = zones.find(zone => zone.id === id);
  const selector = message ? <p role="status">{message}</p> : (
    <label>Delivery area
      <select className="checkout-input w-full capitalize" value={selected?.id ?? ""}
        onChange={event => {
          setId(event.target.value);
          try { sessionStorage.setItem("deliveryZone", event.target.value); } catch {}
        }}>
        <option value="">Choose an area</option>
        {zones.map(zone => <option key={zone.id} value={zone.id}>
          {zone.area}, {zone.city}, {zone.province}
        </option>)}
      </select>
      <small>We deliver to the listed areas only.</small>
    </label>
  );
  return { selected, selector };
}

export function CartDelivery({ subtotal }: { subtotal: number }) {
  const { selected, selector } = useDelivery();
  return <div className="my-3 space-y-2 text-sm">
    <details><summary className="cursor-pointer text-emerald-900 underline">Estimate delivery</summary>{selector}</details>
    <div aria-live="polite">{selected ? <>
      <p className="capitalize">Delivery to {selected.area}, {selected.city} · {formatPrice(selected.feePaisa / 100, 2)}</p>
      <strong>Estimated total · {formatPrice(subtotal + selected.feePaisa / 100, 2)}</strong>
    </> : "Delivery fee and total shown at checkout."}</div>
  </div>;
}
