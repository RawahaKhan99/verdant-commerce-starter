export function formatPrice(amount: number, fractionDigits = 0, currency = "PKR") {
  if (!/^[A-Z]{3}$/.test(currency)) {
    return `${amount.toFixed(fractionDigits)} ${currency}`.trim();
  }
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency,
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits
  }).format(amount).replace("PKR", "Rs.");
}
