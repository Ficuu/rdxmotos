/** Argentina no tiene horario de verano: siempre UTC−3. */
export const AR_TIMEZONE = "America/Argentina/Buenos_Aires";
const AR_OFFSET = "-03:00";

const dateTimeFormatter = new Intl.DateTimeFormat("es-AR", {
  timeZone: AR_TIMEZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const dateFormatter = new Intl.DateTimeFormat("es-AR", { timeZone: AR_TIMEZONE, day: "2-digit", month: "2-digit", year: "numeric" });

export function formatDateTime(date: Date): string {
  return dateTimeFormatter.format(date);
}

export function formatDate(date: Date): string {
  return dateFormatter.format(date);
}

/** Date → valor para <input type="datetime-local"> en hora argentina. */
export function toDateTimeLocal(date: Date | null | undefined): string {
  if (!date) return "";
  const local = new Date(date.getTime() - 3 * 3_600_000);
  return local.toISOString().slice(0, 16);
}

/** Valor de <input type="datetime-local"> (hora argentina) → Date. */
export function fromDateTimeLocal(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00${AR_OFFSET}`);
  return Number.isNaN(date.getTime()) ? null : date;
}
