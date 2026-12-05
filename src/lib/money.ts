/** Montos en centavos enteros. Nunca se opera con pesos en punto flotante. */
export type Cents = number;

const DECIMAL_RE = /^(-)?(\d+)(?:\.(\d+))?$/;

/** Convierte un Decimal de Prisma, un string o un número a centavos. Redondea al centavo. */
export function toCents(value: { toString(): string } | string | number): Cents {
  const text = typeof value === "number" ? value.toFixed(3) : value.toString().trim();
  const match = DECIMAL_RE.exec(text);
  if (!match) throw new Error(`Monto inválido: ${text}`);
  const [, sign, int, frac = ""] = match;
  const padded = (frac + "000").slice(0, 3);
  // tres decimales para redondear el tercero, mitad hacia arriba
  const milli = BigInt(int!) * 1000n + BigInt(padded);
  const cents = Number((milli + 5n) / 10n);
  return sign && cents !== 0 ? -cents : cents;
}

/** Centavos → string decimal para guardar en una columna Decimal(14,2). */
export function fromCents(cents: Cents): string {
  assertCents(cents);
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

const arsFormatter = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  minimumFractionDigits: 2,
});

/** Formato de precio: $89.990,00 */
export function formatARS(cents: Cents): string {
  assertCents(cents);
  return arsFormatter.format(cents / 100).replace(/\s/g, "");
}

/** Porcentaje de un monto, redondeado al centavo (mitad hacia arriba). Admite porcentajes con 2 decimales. */
export function percentOf(cents: Cents, percent: number): Cents {
  assertCents(cents);
  const basisPoints = Math.round(percent * 100);
  return Math.round((cents * basisPoints) / 10_000);
}

export function assertCents(value: number): void {
  if (!Number.isSafeInteger(value)) throw new Error(`Monto en centavos inválido: ${value}`);
}
