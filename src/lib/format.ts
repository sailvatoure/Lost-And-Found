const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

const shortDateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

const dateTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

const numberFormatter = new Intl.NumberFormat("id-ID");

function toDate(value: string | Date): Date {
  return value instanceof Date ? value : new Date(value);
}

/** Example: 12 November 2026 */
export function formatDate(value: string | Date): string {
  return dateFormatter.format(toDate(value));
}

/** Example: 12 Nov 2026 — used in dense metadata rows. */
export function formatShortDate(value: string | Date): string {
  return shortDateFormatter.format(toDate(value));
}

/** Example: 12 November 2026, 14.30 */
export function formatDateTime(value: string | Date): string {
  return dateTimeFormatter.format(toDate(value));
}

/** Example: 1.204 */
export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

/** Converts an ISO date to the value expected by <input type="date" />. */
export function toDateInputValue(value: string | Date): string {
  return toDate(value).toISOString().slice(0, 10);
}

/** Today's date in Asia/Jakarta as YYYY-MM-DD. */
export function todayInJakarta(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(new Date());

  return parts;
}
