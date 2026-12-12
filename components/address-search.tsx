"use client";

import { useEffect, useState } from "react";

const apiKey = process.env.NEXT_PUBLIC_GEOAPIFY_KEY;

export function AddressSearch({ city }: { city: string }) {
  const [street, setStreet] = useState("");
  const [options, setOptions] = useState<string[]>([]);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    setOptions([]);
    if (!apiKey || !editing || street.trim().length < 4 || !city) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const params = new URLSearchParams({
        text: street + ", " + city, filter: "countrycode:pk", limit: "5", format: "json", apiKey,
      });
      try {
        const response = await fetch("https://api.geoapify.com/v1/geocode/autocomplete?" + params, { signal: controller.signal });
        if (!response.ok) return;
        const data = await response.json();
        if (!controller.signal.aborted) setOptions(data.results.map((item: { formatted: string }) => item.formatted));
      } catch { /* Manual entry works offline or after quota exhaustion. */ }
    }, 450);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [street, editing, city]);

  return <div>
    <label>Street address *
      <input name="addressLine1" type="text" required maxLength={250} autoComplete="address-line1"
        className="checkout-input" placeholder="House number, street, area" value={street}
        onChange={event => { setEditing(true); setStreet(event.target.value); }}/>
    </label>
    {options.map((address, index) => <button key={index} type="button"
      className="block w-full border-b p-2 text-left text-sm hover:bg-emerald-50"
      onClick={() => { setEditing(false); setStreet(address); }}>{address}</button>)}
    {apiKey && <small>Check the house number and delivery area. Suggestions by <a href="https://www.geoapify.com/">Geoapify</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a></small>}
  </div>;
}
