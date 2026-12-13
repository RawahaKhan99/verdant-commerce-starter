"use client";

import { useEffect, useState } from "react";

import { matchesArea, suggestAddresses, type AddressSuggestion } from "@/lib/address-suggestions";

const apiKey = process.env.NEXT_PUBLIC_GEOAPIFY_KEY;

export function AddressSearch({ city, area }: { city: string; area: string }) {
  const [street, setStreet] = useState("");
  const [options, setOptions] = useState<AddressSuggestion[]>([]);
  const [editing, setEditing] = useState(false);
  const [picked, setPicked] = useState<AddressSuggestion>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
    setOptions([]);
    if (!apiKey || !editing || street.trim().length < 4 || !city) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const results = await suggestAddresses(street.trim(), city, area, apiKey, controller.signal);
        if (!controller.signal.aborted) setOptions(results);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }, 450);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [street, editing, city, area]);

  return <div>
    <label>Street address *
      <input name="addressLine1" type="text" required maxLength={250} autoComplete="address-line1"
        className="checkout-input" placeholder="House number, street, area" value={street}
        onChange={event => { setPicked(undefined); setEditing(true); setStreet(event.target.value); }}/>
    </label>
    {options.map((address, index) => <button key={index} type="button"
      className="block w-full border-b p-2 text-left text-sm hover:bg-emerald-50"
      onClick={() => { setEditing(false); setPicked(address); setStreet(address.formatted); }}>{address.formatted}</button>)}
    {failed && <p role="status">Address suggestions are unavailable. Continue with your typed address.</p>}
    {city && street.trim() && !matchesArea(picked ?? { formatted: street }, city, area) && (
      <label className="mt-2 flex items-start gap-2 text-sm">
        <input key={JSON.stringify([street, area, city])} type="checkbox" required />
        <span>Confirm this address is within {area}, {city}, or choose another delivery area.</span>
      </label>
    )}
    {apiKey && <small>Check the house number and delivery area. Suggestions by <a href="https://www.geoapify.com/">Geoapify</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a></small>}
  </div>;
}
