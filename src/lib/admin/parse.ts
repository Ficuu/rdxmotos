import { z } from "zod";
import { toCents, type Cents } from "@/lib/money";
import { SLUG_RE } from "@/lib/validation/params";

/**
 * Monto escrito por una persona en Argentina → centavos.
 * Acepta "89990", "89990.50", "89.990", "89.990,50", "$ 89.990". Devuelve null si no se entiende.
 */
export function parseMoneyInput(raw: string): Cents | null {
  let text = raw.trim().replace(/^\$\s*/, "").replace(/\s/g, "");
  if (!text) return null;
  if (text.includes(",")) {
    // coma decimal: los puntos son de miles
    if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(text)) return null;
    text = text.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(text)) {
    // "89.990": puntos de miles
    text = text.replace(/\./g, "");
  } else if (!/^\d+(\.\d{1,2})?$/.test(text)) {
    return null;
  }
  return toCents(text);
}

export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

// ───────── Campos de formulario (FormData → valores) ─────────

const emptyToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

/** Texto opcional: "" → undefined. */
export const optionalString = (max: number) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(max).optional());

/** Id de un registro (cuid u otro id propio): letras, números, guion y guion bajo. */
export const idField = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/, "Id inválido");
export const optionalIdField = z.preprocess(emptyToUndefined, idField.optional());

/**
 * Valida un id que llega a una server action (por ejemplo, ligado con `.bind`). Aunque en el código sea un
 * string, el navegador puede mandar cualquier cosa: si no es un id, corta antes de llegar a la base.
 */
export function assertId(value: unknown): asserts value is string {
  if (!idField.safeParse(value).success) throw new Error("Id inválido");
}

/** Valida el id de una URL del panel. */
export function isId(value: unknown): value is string {
  return idField.safeParse(value).success;
}

export const requiredString = (min: number, max: number, message = "Obligatorio") =>
  z.string({ error: message }).trim().min(min, message).max(max);

/** Checkbox: presente = true. */
export const checkbox = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());

export const intField = (min: number, max: number) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() !== "" ? Number(v) : v), z.number({ error: "Número inválido" }).int("Debe ser un número entero").min(min).max(max));

export const optionalIntField = (min: number, max: number) =>
  z.preprocess(
    (v) => (typeof v === "string" ? (v.trim() === "" ? undefined : Number(v)) : v),
    z.number({ error: "Número inválido" }).int("Debe ser un número entero").min(min).max(max).optional(),
  );

/** Monto en pesos → centavos. */
export const moneyField = z
  .string({ error: "Obligatorio" })
  .transform((v, ctx) => {
    const cents = parseMoneyInput(v);
    if (cents === null) {
      ctx.addIssue({ code: "custom", message: "Monto inválido" });
      return z.NEVER;
    }
    return cents;
  });

export const optionalMoneyField = z.preprocess(emptyToUndefined, moneyField.optional());

export const percentField = z.preprocess(
  (v) => (typeof v === "string" ? (v.trim() === "" ? 0 : Number(v.replace(",", "."))) : v),
  z.number({ error: "Porcentaje inválido" }).min(0, "Mínimo 0").max(100, "Máximo 100"),
);

export const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color inválido (#RRGGBB)");

export const slugField = z
  .string()
  .trim()
  .max(80)
  .regex(SLUG_RE, "Solo minúsculas, números y guiones");

/** Link interno ("/productos") o externo con https. */
export const linkField = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .trim()
    .max(300)
    .regex(/^(\/(?!\/)[^\s]*|https:\/\/[^\s]+)$/, "Usá un link interno (/...) o https://...")
    .optional(),
);

/** Lee un FormData como objeto; los campos repetidos (checkbox múltiples) quedan como array. */
export function formToObject(formData: FormData, arrays: string[] = []): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of new Set(formData.keys())) {
    if (key.startsWith("$ACTION")) continue;
    out[key] = arrays.includes(key) ? formData.getAll(key).map(String) : formData.get(key);
  }
  for (const key of arrays) out[key] ??= [];
  return out;
}
