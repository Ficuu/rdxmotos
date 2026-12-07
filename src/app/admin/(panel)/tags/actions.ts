"use server";

import { assertId } from "@/lib/admin/parse";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fromError, fromZodError, ok, type ActionState } from "@/lib/action-state";
import { tagSchema } from "@/lib/admin/schemas";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";

function refresh() {
  revalidatePath("/admin/tags");
  revalidatePath("/", "layout");
}

export async function saveTagAction(id: string | null, _prev: ActionState, formData: FormData): Promise<ActionState> {
  if (id !== null) assertId(id);
  await requireAdmin();
  const parsed = tagSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error);
  const d = parsed.data;
  const data = {
    label: d.label,
    type: d.type,
    bgColor: d.bgColor.toUpperCase(),
    textColor: d.textColor.toUpperCase(),
    promotionId: d.promotionId ?? null,
    sortOrder: d.sortOrder ?? 0,
    active: d.active,
  };
  try {
    if (id) await db().tag.update({ where: { id }, data });
    else await db().tag.create({ data });
  } catch (error) {
    return fromError(error);
  }
  refresh();
  if (!id) redirect("/admin/tags");
  return ok("Tag guardado.");
}

export async function deleteTagAction(id: string): Promise<ActionState> {
  assertId(id);
  await requireAdmin();
  try {
    await db().tag.delete({ where: { id } });
  } catch (error) {
    return fromError(error);
  }
  refresh();
  redirect("/admin/tags");
}
