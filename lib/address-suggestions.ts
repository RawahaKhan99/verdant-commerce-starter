export type AddressSuggestion = { formatted: string; city?: string; suburb?: string; district?: string };

const fold = (text: string) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
function mentions(text: string, name: string) {
  return Boolean(name) && (" " + fold(text) + " ").includes(" " + fold(name) + " ");
}

export function matchesArea(address: AddressSuggestion, city: string, area: string) {
  return mentions(address.city || address.formatted, city) &&
    [address.suburb, address.district, address.formatted].some(part => part && mentions(part, area));
}

export async function suggestAddresses(text: string, city: string, area: string, key: string, signal: AbortSignal) {
  const params = new URLSearchParams({
    text: [text, area, city].join(", "), filter: "countrycode:pk", limit: "5", format: "json", apiKey: key,
  });
  const response = await fetch("https://api.geoapify.com/v1/geocode/autocomplete?" + params, { signal });
  if (!response.ok) throw new Error("Suggestions unavailable");
  const { results } = await response.json();
  if (!Array.isArray(results)) throw new Error("Invalid suggestions");
  const options: AddressSuggestion[] = [];
  for (const item of results) {
    if (item?.country_code !== "pk" || typeof item.formatted !== "string" || !item.formatted.trim() || item.formatted.length > 250) continue;
    if (options.some(option => option.formatted === item.formatted)) continue;
    options.push({ formatted: item.formatted, city: typeof item.city === "string" ? item.city : undefined,
      suburb: typeof item.suburb === "string" ? item.suburb : undefined,
      district: typeof item.district === "string" ? item.district : undefined });
  }
  return options.sort((a, b) => Number(matchesArea(b, city, area)) - Number(matchesArea(a, city, area)));
}
