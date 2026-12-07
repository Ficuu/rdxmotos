"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fail, fromError, fromZodError, ok, type ActionState } from "@/lib/action-state";
import { slugify, assertId } from "@/lib/admin/parse";
import { categorySchema } from "@/lib/admin/schemas";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";

function refresh() {
  revalidatePath("/admin/categorias");
  revalidatePath("/", "layout");
}

/** ¿Poner `parentId` como padre de `id` crearía un ciclo? */
async function createsCycle(id: string, parentId: string): Promise<boolean> {
  let current: string | null = parentId;
  for (let depth = 0; current && depth < 50; depth++) {
    if (current === id) return true;
    const row: { parentId: string | null } | null = await db().category.findUnique({ where: { id: current }, select: { parentId: true } });
    current = row?.parentId ?? null;
  }
  return false;
}

export async function saveCategoryAction(id: string | null, _prev: ActionState, formData: FormData): Promise<ActionState> {
  if (id !== null) assertId(id);
  await requireAdmin();
  const parsed = categorySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error);
  const d = parsed.data;
  if (id && d.parentId && (await createsCycle(id, d.parentId))) {
    return fail("Una categoría no puede estar dentro de sí misma.", { fieldErrors: { parentId: "Elegí otra categoría padre" } });
  }
  const data = {
    name: d.name,
    slug: d.slug ?? slugify(d.name),
    description: d.description ?? null,
    parentId: d.parentId ?? null,
    sortOrder: d.sortOrder ?? 0,
    active: d.active,
  };
  try {
    if (id) await db().category.update({ where: { id }, data });
    else await db().category.create({ data });
  } catch (error) {
    return fromError(error);
  }
  refresh();
  if (!id) redirect("/admin/categorias");
  return ok("Categoría guardada.");
}

export async function deleteCategoryAction(id: string): Promise<ActionState> {
  assertId(id);
  await requireAdmin();
  const children = await db().category.count({ where: { parentId: id } });
  if (children > 0) return fail("Tiene subcategorías: movelas o eliminalas primero.");
  try {
    await db().category.delete({ where: { id } });
  } catch (error) {
    return fromError(error);
  }
  refresh();
  redirect("/admin/categorias");
}
