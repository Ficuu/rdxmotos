"use server";

import { revalidatePath } from "next/cache";
import { fromError, fromZodError, ok, type ActionState } from "@/lib/action-state";
import { settingsSchema } from "@/lib/admin/schemas";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";
import { fromCents } from "@/lib/money";

export async function saveSettingsAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const flat: Record<string, unknown> = {};
  const sender: Record<string, unknown> = {};
  for (const [key, value] of formData) {
    if (key.startsWith("$ACTION")) continue;
    if (key.startsWith("sender.")) sender[key.slice("sender.".length)] = value;
    else flat[key] = value;
  }
  const parsed = settingsSchema.safeParse({ ...flat, sender });
  if (!parsed.success) return fromZodError(parsed.error);
  const { sender: s, shippingCost, freeShippingThreshold, transferDiscountPercent, cashDiscountPercent, ...rest } = parsed.data;

  const nullable = <T,>(v: T | undefined) => (v === undefined ? null : v);
  const senderData = Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined));
  const data = {
    storeName: rest.storeName,
    phone: nullable(rest.phone),
    whatsapp: nullable(rest.whatsapp),
    email: nullable(rest.email),
    instagram: nullable(rest.instagram),
    facebook: nullable(rest.facebook),
    promoBarText: nullable(rest.promoBarText),
    bankName: nullable(rest.bankName),
    bankCbu: nullable(rest.bankCbu),
    bankAlias: nullable(rest.bankAlias),
    bankHolder: nullable(rest.bankHolder),
    bankHolderTaxId: nullable(rest.bankHolderTaxId),
    transferDiscountEnabled: rest.transferDiscountEnabled,
    transferDiscountPercent: String(transferDiscountPercent),
    cashEnabled: rest.cashEnabled,
    cashDiscountEnabled: rest.cashDiscountEnabled,
    cashDiscountPercent: String(cashDiscountPercent),
    pickupEnabled: rest.pickupEnabled,
    pickupAddress: nullable(rest.pickupAddress),
    pickupHours: nullable(rest.pickupHours),
    pickupInstructions: nullable(rest.pickupInstructions),
    shippingCost: fromCents(shippingCost),
    freeShippingThreshold: freeShippingThreshold === undefined ? null : fromCents(freeShippingThreshold),
    unpaidOrderExpiryHours: nullable(rest.unpaidOrderExpiryHours),
    correoSender: senderData,
  };
  try {
    await db().storeSettings.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
  } catch (error) {
    return fromError(error);
  }
  revalidatePath("/", "layout");
  return ok("Configuración guardada.");
}
