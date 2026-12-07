"use server";

import { assertId } from "@/lib/admin/parse";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fail, fromError, fromZodError, ok, type ActionState } from "@/lib/action-state";
import { adminNotesSchema, confirmPaymentSchema, manualDispatchSchema, statusChangeSchema } from "@/lib/admin/schemas";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";
import { fromCents } from "@/lib/money";
import { dispatchManually } from "@/lib/orders/dispatch";
import { collectCashAndDeliver, confirmPayment, transitionOrder } from "@/lib/orders/transition";

function refresh(orderId: string) {
  revalidatePath(`/admin/pedidos/${orderId}`);
  revalidatePath("/admin/pedidos");
  revalidatePath("/admin");
}

/** Los cambios de estado ocultan el formulario que los hizo: el aviso se muestra arriba de la página. */
function done(orderId: string, key: "pago" | "efectivo" | "estado" | "despacho"): never {
  refresh(orderId);
  redirect(`/admin/pedidos/${orderId}?hecho=${key}`);
}

export async function confirmPaymentAction(orderId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  assertId(orderId);
  const admin = await requireAdmin();
  const parsed = confirmPaymentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error);
  const { amount, reference, note } = parsed.data;
  try {
    await confirmPayment(
      db(),
      orderId,
      { amount: amount === undefined ? undefined : fromCents(amount), reference, note },
      { adminUserId: admin.id },
    );
  } catch (error) {
    return fromError(error);
  }
  done(orderId, "pago");
}

export async function collectCashAction(orderId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  assertId(orderId);
  const admin = await requireAdmin();
  const parsed = confirmPaymentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error);
  try {
    const order = await db().order.findUnique({ where: { id: orderId }, select: { deliveryMethod: true, paymentMethod: true } });
    if (!order || order.deliveryMethod !== "PICKUP" || order.paymentMethod !== "CASH") {
      return fail("Solo para pedidos con retiro en el local pagados en efectivo.");
    }
    const { amount, note } = parsed.data;
    await collectCashAndDeliver(db(), orderId, { amount: amount === undefined ? undefined : fromCents(amount), note }, { adminUserId: admin.id });
  } catch (error) {
    return fromError(error);
  }
  done(orderId, "efectivo");
}

export async function changeStatusAction(orderId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  assertId(orderId);
  const admin = await requireAdmin();
  const parsed = statusChangeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error);
  const { to, note } = parsed.data;
  try {
    await transitionOrder(db(), orderId, to, { adminUserId: admin.id, note });
  } catch (error) {
    return fromError(error);
  }
  done(orderId, "estado");
}

/** Despacho con número de seguimiento cargado a mano (sin alta por API). */
export async function manualDispatchAction(orderId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  assertId(orderId);
  const admin = await requireAdmin();
  const parsed = manualDispatchSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error);
  const { trackingNumber, note } = parsed.data;
  try {
    await dispatchManually(db(), orderId, trackingNumber, { adminUserId: admin.id, note });
  } catch (error) {
    return fromError(error);
  }
  done(orderId, "despacho");
}

export async function updateAdminNotesAction(orderId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  assertId(orderId);
  await requireAdmin();
  const parsed = adminNotesSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error);
  try {
    await db().order.update({ where: { id: orderId }, data: { adminNotes: parsed.data.adminNotes ?? null } });
  } catch (error) {
    return fromError(error);
  }
  refresh(orderId);
  return ok("Notas guardadas.");
}
