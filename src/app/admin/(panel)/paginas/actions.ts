"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fromError, fromZodError, ok, type ActionState } from "@/lib/action-state";
import { slugify, assertId } from "@/lib/admin/parse";
import { pageSchema } from "@/lib/admin/schemas";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";

export async function savePageAction(id: string | null, _prev: ActionState, formData: FormData): Promise<ActionState> {
  if (id !== null) assertId(id);
  await requireAdmin();
  const parsed = pageSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error);
  const data = { ...parsed.data, slug: parsed.data.slug ?? slugify(parsed.data.title) };
  let saved: { id: string; slug: string };
  try {
    saved = id ? await db().page.update({ where: { id }, data }) : await db().page.create({ data });
  } catch (error) {
    return fromError(error);
  }
  revalidatePath("/admin/paginas");
  revalidatePath(`/paginas/${saved.slug}`);
  revalidatePath("/", "layout");
  if (!id) redirect(`/admin/paginas/${saved.id}`);
  return ok("Página guardada.");
}

export async function deletePageAction(id: string): Promise<ActionState> {
  assertId(id);
  await requireAdmin();
  try {
    await db().page.delete({ where: { id } });
  } catch (error) {
    return fromError(error);
  }
  revalidatePath("/admin/paginas");
  revalidatePath("/", "layout");
  redirect("/admin/paginas");
}
