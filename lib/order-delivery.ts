export const deliveryFieldLimits = { courierName: 80, trackingNumber: 100, trackingUrl: 2048 };

export type DeliveryDetails = { courierName: string | null; trackingNumber: string | null; trackingUrl?: string | null };
export type DeliveryFieldErrors = Partial<Record<keyof DeliveryDetails, string>>;

export const emptyDelivery: DeliveryDetails = { courierName: null, trackingNumber: null };

// Manual entries use Pakistan time regardless of the administrator's browser timezone.
export function readHandoverTime(value: unknown, now: Date): Date | null {
  if (value === undefined) return now;
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)) return null;
  const local = new Date(value + ":00Z");
  if (!Number.isFinite(local.getTime()) || local.toISOString().slice(0, 16) !== value) return null;
  const instant = new Date(value + ":00+05:00");
  return instant <= now ? instant : null;
}

export function readDeliveryDetails(value: unknown): { details: DeliveryDetails; errors: DeliveryFieldErrors } {
  const details = { ...emptyDelivery };
  const errors: DeliveryFieldErrors = {};
  const labels = { courierName: "Courier name", trackingNumber: "Tracking number" };

  for (const field of ["courierName", "trackingNumber"] as const) {
    const input = isDeliveryInput(value) ? value[field] : undefined;
    if (input === undefined || input === null) continue;
    const limit = deliveryFieldLimits[field];
    if (typeof input !== "string") {
      errors[field] = `${labels[field]} must be text.`;
      continue;
    }
    const trimmed = input.trim();
    if (trimmed.length > limit || /[\p{Cc}\p{Zl}\p{Zp}\p{Cs}]/u.test(trimmed)) {
      errors[field] = `${labels[field]} must be a single line of up to ${limit} characters.`;
      continue;
    }
    details[field] = trimmed || null;
  }
  if (details.trackingNumber && !details.courierName && !errors.courierName) {
    errors.courierName = "Enter a courier name when providing a tracking number.";
  }
  if (isDeliveryInput(value) && value.trackingUrl != null && value.trackingUrl !== "") {
    const url = customerTrackingUrl(value.trackingUrl);
    if (url) details.trackingUrl = url;
    else errors.trackingUrl = "Enter a customer-facing HTTPS tracking URL without embedded credentials.";
  }
  return { details, errors };
}

export function customerTrackingUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048 || !/^https:\/\//i.test(value) || /[\s\\]/u.test(value)) return null;
  try {
    const url = new URL(value);
    return url.hostname.includes(".") && !url.username && !url.password ? value : null;
  } catch {
    return null;
  }
}

export function isDeliveryInput(value: unknown): value is Partial<Record<keyof DeliveryDetails, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value) &&
    Object.keys(value).every(key => key === "courierName" || key === "trackingNumber" || key === "trackingUrl");
}
