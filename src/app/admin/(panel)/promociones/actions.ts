"use server";

import { assertId } from "@/lib/admin/parse";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fromError, fromZodError, ok, type ActionState } from "@/lib/action-state";
import { promotionBaseSchema, promotionConfigFields } from "@/lib/admin/schemas";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";
import { promotionConfigSchemas } from "@/lib/pricing/promotion-config";

function refresh() {
  revalidatePath("/admin/promociones");
  revalidatePath("/", "layout");
}

/** Arma el JSON de configuración según el tipo y lo valida con el mismo esquema que usa el cálculo de precios. */
function buildConfig(type: keyof typeof promotionConfigFields, scope: "TAGGED" | "ALL", form: Record<string, unknown>) {
  let config: Record<string, number | string>;
  switch (type) {
    case "BUY_X_PAY_Y": {
      const f = promotionConfigFields.BUY_X_PAY_Y.safeParse(form);
      if (!f.success) return { error: f.error };
      config = { buy: f.data.buy, pay: f.data.pay, scope };
      break;
    }
    case "PERCENTAGE": {
      const f = promotionConfigFields.PERCENTAGE.safeParse(form);
      if (!f.success) return { error: f.error };
      config = { percent: f.data.percent, scope };
      break;
    }
    case "FREE_SHIPPING_OVER": {
      const f = promotionConfigFields.FREE_SHIPPING_OVER.safeParse(form);
      if (!f.success) return { error: f.error };
      config = { minSubtotal: f.data.minSubtotal / 100, scope };
      break;
    }
  }
  const checked = promotionConfigSchemas[type].safeParse(config);
  return checked.success ? { config } : { error: checked.error };
}

export async function savePromotionAction(id: string | null, _prev: ActionState, formData: FormData): Promise<ActionState> {
  if (id !== null) assertId(id);
  await requireAdmin();
  const form = Object.fromEntries(formData);
  const base = promotionBaseSchema.safeParse(form);
  if (!base.success) return fromZodError(base.error);
  const built = buildConfig(base.data.type, base.data.scope, form);
  if (built.error) return fromZodError(built.error);

  const data = {
    name: base.data.name,
    type: base.data.type,
    config: built.config!,
    startsAt: base.data.startsAt ?? null,
    endsAt: base.data.endsAt ?? null,
    active: base.data.active,
  };
  try {
    if (id) await db().promotion.update({ where: { id }, data });
    else await db().promotion.create({ data });
  } catch (error) {
    return fromError(error);
  }
  refresh();
  if (!id) redirect("/admin/promociones");
  return ok("Promoción guardada.");
}

export async function deletePromotionAction(id: string): Promise<ActionState> {
  assertId(id);
  await requireAdmin();
  const tags = await db().tag.count({ where: { promotionId: id } });
  try {
    await db().promotion.delete({ where: { id } });
  } catch (error) {
    return fromError(error);
  }
  refresh();
  if (tags > 0) revalidatePath("/admin/tags");
  redirect("/admin/promociones");
}

