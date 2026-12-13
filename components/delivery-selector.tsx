"use client";

import { useEffect, useState } from "react";
import { formatPrice } from "@/lib/format-price";

type Zone = { id: string; city: string; area: string; province: string; feePaisa: number };

export function useDelivery() {
  const [zones, setZones] = useState<Zone[]>([]);
  const [id, setId] = useState("");
  const [message, setMessage] = useState("Checking coverage…");

  const [revision, setRevision] = useState(0);
  const reload = () => { setZones([]); setMessage("Checking coverage…"); setRevision(n => n + 1); };
  useEffect(() => {
    const controller = new AbortController();
    function sync() {
      try { setId(sessionStorage.getItem("deliveryZone") ?? ""); } catch { /* Storage can be disabled. */ }
    }
    sync();
    window.addEventListener("delivery-zone-change", sync);
    fetch("/api/delivery-rates", { cache: "no-store", signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw Error();
        const list: Zone[] = await response.json();
        if (controller.signal.aborted) return;
        setZones(list);
        setMessage(list.length ? "" : "Delivery is currently unavailable.");
      })
      .catch(() => {
        if (!controller.signal.aborted) setMessage("Unable to check delivery.");
      });
    return () => { controller.abort(); window.removeEventListener("delivery-zone-change", sync); };
  }, [revision]);

  const selected = zones.find(zone => zone.id === id);
  const selector = message ? <div><p role="status">{message}</p>{!message.startsWith("Checking") && <button type="button" onClick={reload} className="underline">Check coverage again</button>}</div> : (
    <label>Delivery area
      <select className="checkout-input w-full capitalize" value={selected?.id ?? ""}
        onChange={event => {
          setId(event.target.value);
          try { sessionStorage.setItem("deliveryZone", event.target.value); window.dispatchEvent(new Event("delivery-zone-change")); } catch {}
        }}>
        <option value="">Choose an area</option>
        {zones.map(zone => <option key={zone.id} value={zone.id}>
          {zone.area}, {zone.city}, {zone.province}
        </option>)}
      </select>
      <small>We deliver to the listed areas only.</small>
    </label>
  );
  return { selected, selector, reload };
}

export function CartDelivery({ subtotal }: { subtotal: number }) {
  const { selected, selector } = useDelivery();
  return <div className="my-3 space-y-2 text-sm">
    <details><summary className="cursor-pointer text-emerald-900 underline">Estimate delivery</summary>{selector}</details>
    <div aria-live="polite">{selected ? <>
      <p className="capitalize">Delivery to {selected.area}, {selected.city} · {formatPrice(selected.feePaisa / 100, 2)}</p>
      <strong>Estimated total · {formatPrice(subtotal + selected.feePaisa / 100, 2)}</strong>
    </> : <><p>Delivery fee · Select an area</p><p>Estimated total · Awaiting delivery estimate</p></>}</div>
  </div>;
}
