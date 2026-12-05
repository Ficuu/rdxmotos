import { z } from "zod";
import { OrderError } from "@/lib/orders/errors";
import { InvalidTransitionError } from "@/lib/orders/state-machine";

/** Resultado de una server action usada desde un formulario. */
export type ActionState = {
  ok: boolean;
  message?: string;
  details?: string[];
  fieldErrors?: Record<string, string>;
} | null;

export function ok(message?: string): ActionState {
  return { ok: true, message };
}

export function fail(message: string, extra: Omit<NonNullable<ActionState>, "ok" | "message"> = {}): ActionState {
  return { ok: false, message, ...extra };
}

/** Errores de zod → un mensaje por campo (la ruta se une con puntos: "config.buy"). */
export function fromZodError(error: z.ZodError, message = "Revisá los campos marcados."): ActionState {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    fieldErrors[key] ??= issue.message;
  }
  return fail(message, { fieldErrors });
}

/** Traduce errores conocidos a un mensaje para el usuario; los desconocidos se registran y se ocultan. */
export function fromError(error: unknown): ActionState {
  if (error instanceof z.ZodError) return fromZodError(error);
  if (error instanceof OrderError) return fail(error.message, { details: error.details });
  if (error instanceof InvalidTransitionError) return fail(error.message);
  if (isUniqueViolation(error)) return fail("Ya existe un registro con ese valor (por ejemplo, el mismo slug o SKU).");
  console.error(error);
  return fail("Ocurrió un error inesperado. Volvé a intentar.");
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && (error as { code: unknown }).code === "P2002";
}
