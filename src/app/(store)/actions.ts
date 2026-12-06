"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fail, fromZodError, ok, type ActionState } from "@/lib/action-state";
import { quoteCart, type QuoteResult } from "@/lib/cart/quote";
import { db } from "@/lib/db";
import { createOrder } from "@/lib/orders/create-order";
import { OrderError } from "@/lib/orders/errors";
import { parseOrderNumber } from "@/lib/orders/state-machine";
import { clientIp, limiter } from "@/lib/security/rate-limit";
import { checkoutItemSchema, checkoutSchema } from "@/lib/validation/checkout";
import { createWithdrawalRequest, withdrawalSchema } from "@/lib/withdrawal/withdrawal";

async function ip(): Promise<string> {
  return clientIp(await headers());
}

const quoteSchema = z.object({
  items: z.array(checkoutItemSchema).max(50),
  delivery: z.enum(["HOME", "BRANCH", "PICKUP"]).nullable(),
  paymentMethod: z.enum(["TRANSFER", "CASH"]).nullable(),
});

export type QuoteResponse = { ok: true; quote: QuoteResult } | { ok: false; message: string };

/** Recalcula el carrito con precios, stock y promociones del servidor. */
export async function quoteCartAction(input: unknown): Promise<QuoteResponse> {
  if (!limiter("quote-ip").hit(await ip()).allowed) {
    return { ok: false, message: "Demasiadas consultas seguidas. Esperá unos minutos y volvé a intentar." };
  }
  const parsed = quoteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "El carrito tiene datos inválidos." };
  try {
    return { ok: true, quote: await quoteCart(db(), parsed.data) };
  } catch (error) {
    console.error(error);
    return { ok: false, message: "No pudimos calcular el carrito. Volvé a intentar." };
  }
}

export type PlaceOrderResponse =
  | { ok: true; token: string }
  | { ok: false; message: string; details?: string[]; fieldErrors?: Record<string, string> };

/** Crea el pedido. Todo se valida y recalcula en el servidor. */
export async function placeOrderAction(input: unknown): Promise<PlaceOrderResponse> {
  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) {
    const state = fromZodError(parsed.error, "Revisá los datos marcados.")!;
    return { ok: false, message: state.message!, fieldErrors: state.fieldErrors };
  }
  // Se cuentan los intentos con datos válidos: corregir un campo no consume intentos.
  const limit = limiter("checkout-ip").hit(await ip());
  if (!limit.allowed) {
    const minutes = Math.ceil(limit.retryAfterMs / 60_000);
    return { ok: false, message: `Hiciste muchos pedidos seguidos. Probá de nuevo en ${minutes} ${minutes === 1 ? "minuto" : "minutos"}.` };
  }
  try {
    const order = await createOrder(db(), parsed.data);
    return { ok: true, token: order.publicToken };
  } catch (error) {
    if (error instanceof OrderError) return { ok: false, message: error.message, details: error.details };
    console.error(error);
    return { ok: false, message: "No pudimos crear el pedido. Volvé a intentar en unos minutos." };
  }
}

const newsletterSchema = z.object({
  name: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.string().trim().max(80).optional()),
  email: z.email("Ingresá un email válido").max(200),
});

export async function subscribeAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = newsletterSchema.safeParse({ name: formData.get("name") ?? "", email: String(formData.get("email") ?? "").trim() });
  if (!parsed.success) return fromZodError(parsed.error, "Revisá el email.");
  if (!limiter("newsletter-ip").hit(await ip()).allowed) return fail("Demasiados intentos. Probá más tarde.");
  const email = parsed.data.email.toLowerCase();
  try {
    const existing = await db().newsletterSubscriber.findUnique({ where: { email } });
    if (existing && !existing.unsubscribedAt) {
      return fail("Ese email ya está suscripto.", { fieldErrors: { email: "Ya está suscripto" } });
    }
    await db().newsletterSubscriber.upsert({
      where: { email },
      create: { email, name: parsed.data.name ?? null },
      update: { unsubscribedAt: null, name: parsed.data.name ?? existing?.name ?? null },
    });
  } catch (error) {
    console.error(error);
    return fail("No pudimos guardar tu suscripción. Volvé a intentar.");
  }
  return ok("¡Listo! Te vamos a avisar de las novedades.");
}

const trackingSchema = z.object({
  number: z.string().trim().min(1, "Ingresá el número de pedido").max(20),
  email: z.email("Ingresá el email con el que compraste").max(200),
});

/** Seguimiento por número de pedido + email. El mensaje de error no dice cuál de los dos falló. */
export async function findOrderAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = trackingSchema.safeParse({ number: formData.get("number") ?? "", email: String(formData.get("email") ?? "").trim() });
  if (!parsed.success) return fromZodError(parsed.error);
  if (!limiter("tracking-ip").hit(await ip()).allowed) return fail("Demasiadas consultas. Probá en unos minutos.");
  const number = parseOrderNumber(parsed.data.number);
  const order =
    number === null
      ? null
      : await db().order.findFirst({ where: { number, customerEmail: parsed.data.email.toLowerCase() }, select: { publicToken: true } });
  if (!order) return fail("No encontramos un pedido con ese número y ese email.");
  redirect(`/seguimiento/${order.publicToken}`);
}

/** Botón de arrepentimiento: registra la solicitud y muestra el código en el momento. */
export async function withdrawalAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const field = (name: string) => String(formData.get(name) ?? "");
  const parsed = withdrawalSchema.safeParse({
    name: field("name"),
    email: field("email").trim(),
    phone: field("phone"),
    orderNumber: field("orderNumber"),
    comment: field("comment"),
  });
  if (!parsed.success) return fromZodError(parsed.error, "Revisá los datos marcados.");
  if (!limiter("withdrawal-ip").hit(await ip()).allowed) return fail("Demasiadas solicitudes seguidas. Probá en unos minutos o escribinos por WhatsApp.");
  let code: string;
  try {
    ({ code } = await createWithdrawalRequest(db(), parsed.data));
  } catch (error) {
    console.error(error);
    return fail("No pudimos registrar la solicitud. Volvé a intentar o escribinos por WhatsApp.");
  }
  redirect(`/arrepentimiento/${code}`);
}
