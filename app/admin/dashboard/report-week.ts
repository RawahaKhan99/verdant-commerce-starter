const weekLength = 7;
const karachiCalendar = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Karachi", year: "numeric", month: "numeric", day: "numeric",
});
const dateLabel = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC", year: "numeric", month: "short", day: "numeric",
});
const weekday = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short" });

export function weeklyAmounts(dailyPaisa: readonly (number | null)[]) {
  let total = 0;
  if (dailyPaisa.length !== weekLength) return null;
  for (const amount of dailyPaisa) {
    if (amount === null) return null;
    total += amount;
  }
  return { total, average: Math.round(total / weekLength) };
}

export function getSalesReport(hasUndatedSales: boolean | null, now = new Date()) {
  const { year, month, day } = Object.fromEntries(
    karachiCalendar.formatToParts(now).map(part => [part.type, Number(part.value)]),
  );
  // These UTC dates represent Karachi calendar labels, never payment instants.
  const dates = Array.from({ length: weekLength }, (_, i) => new Date(Date.UTC(year, month - 1, day - 6 + i)));
  const days = dates.map(date => ({
    iso: date.toISOString().slice(0, 10),
    label: dateLabel.format(date),
    weekday: weekday.format(date),
    paisa: hasUndatedSales === false ? 0 : null,
  }));

  return {
    days,
    amounts: weeklyAmounts(days.map(entry => entry.paisa)),
    range: dateLabel.formatRange(dates[0], dates[weekLength - 1]),
    reason: hasUndatedSales === null ? "Payment records could not be loaded."
      : hasUndatedSales ? "Paid orders have no recorded collection date." : null,
  };
}

export type SalesReport = ReturnType<typeof getSalesReport>;
