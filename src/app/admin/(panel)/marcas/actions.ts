"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fail, fromError, fromZodError, ok, type ActionState } from "@/lib/action-state";
import { slugify, assertId } from "@/lib/admin/parse";
import { brandSchema } from "@/lib/admin/schemas";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { deleteUpload, saveImage, UploadError } from "@/lib/uploads";

function refresh() {
  revalidatePath("/admin/marcas");
  revalidatePath("/", "layout");
}

export async function saveBrandAction(id: string | null, _prev: ActionState, formData: FormData): Promise<ActionState> {
  if (id !== null) assertId(id);
  await requireAdmin();
  const parsed = brandSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error);
  const logo = formData.get("logo");
  const removeLogo = formData.get("removeLogo") === "on";

  let logoUrl: string | undefined;
  try {
    if (logo instanceof File && logo.size > 0) logoUrl = await saveImage(env().UPLOADS_DIR, "brands", logo);
  } catch (error) {
    if (error instanceof UploadError) return fail(error.message, { fieldErrors: { logo: error.message } });
    return fromError(error);
  }

  const data = {
    name: parsed.data.name,
    slug: parsed.data.slug ?? slugify(parsed.data.name),
    active: parsed.data.active,
    ...(logoUrl ? { logoUrl } : removeLogo ? { logoUrl: null } : {}),
  };
  try {
    const previous = id ? await db().brand.findUnique({ where: { id }, select: { logoUrl: true } }) : null;
    if (id) await db().brand.update({ where: { id }, data });
    else await db().brand.create({ data });
    if (previous?.logoUrl && (logoUrl || removeLogo)) await deleteUpload(env().UPLOADS_DIR, previous.logoUrl);
  } catch (error) {
    if (logoUrl) await deleteUpload(env().UPLOADS_DIR, logoUrl);
    return fromError(error);
  }
  refresh();
  if (!id) redirect("/admin/marcas");
  return ok("Marca guardada.");
}

export async function deleteBrandAction(id: string): Promise<ActionState> {
  assertId(id);
  await requireAdmin();
  try {
    const brand = await db().brand.delete({ where: { id } });
    if (brand.logoUrl) await deleteUpload(env().UPLOADS_DIR, brand.logoUrl);
  } catch (error) {
    return fromError(error);
  }
  refresh();
  redirect("/admin/marcas");
}
