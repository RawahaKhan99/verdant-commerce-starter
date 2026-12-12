export const deliveryFieldLimits = { courierName: 80, trackingNumber: 100 };

export type DeliveryDetails = { courierName: string | null; trackingNumber: string | null };
export type DeliveryFieldErrors = Partial<Record<keyof DeliveryDetails, string>>;

export const emptyDelivery: DeliveryDetails = { courierName: null, trackingNumber: null };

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
  return { details, errors };
}

export function isDeliveryInput(value: unknown): value is Partial<Record<keyof DeliveryDetails, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value) &&
    Object.keys(value).every(key => key === "courierName" || key === "trackingNumber");
}
