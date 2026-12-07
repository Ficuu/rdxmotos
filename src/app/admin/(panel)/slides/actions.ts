"use server";

import { assertId } from "@/lib/admin/parse";
import { revalidatePath } from "next/cache";
import { fail, fromError, fromZodError, ok, type ActionState } from "@/lib/action-state";
import { slideSchema } from "@/lib/admin/schemas";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { deleteUpload, saveImage, UploadError } from "@/lib/uploads";

function refresh() {
  revalidatePath("/admin/slides");
  revalidatePath("/");
}

async function saveOptional(file: FormDataEntryValue | null): Promise<string | undefined> {
  return file instanceof File && file.size > 0 ? saveImage(env().UPLOADS_DIR, "slides", file) : undefined;
}

export async function saveSlideAction(id: string | null, _prev: ActionState, formData: FormData): Promise<ActionState> {
  if (id !== null) assertId(id);
  await requireAdmin();
  const parsed = slideSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error);

  const saved: string[] = [];
  let imageUrl: string | undefined;
  let mobileImageUrl: string | undefined;
  try {
    imageUrl = await saveOptional(formData.get("image"));
    if (imageUrl) saved.push(imageUrl);
    mobileImageUrl = await saveOptional(formData.get("mobileImage"));
    if (mobileImageUrl) saved.push(mobileImageUrl);
  } catch (error) {
    for (const url of saved) await deleteUpload(env().UPLOADS_DIR, url);
    if (error instanceof UploadError) return fail(error.message);
    return fromError(error);
  }
  if (!id && !imageUrl) {
    return fail("Elegí la imagen del carrusel.", { fieldErrors: { image: "Obligatoria" } });
  }

  const removeMobile = formData.get("removeMobileImage") === "on";
  const data = {
    alt: parsed.data.alt,
    linkUrl: parsed.data.linkUrl ?? null,
    sortOrder: parsed.data.sortOrder ?? 0,
    active: parsed.data.active,
  };
  try {
    if (id) {
      const previous = await db().heroSlide.findUniqueOrThrow({ where: { id } });
      await db().heroSlide.update({
        where: { id },
        data: {
          ...data,
          ...(imageUrl && { imageUrl }),
          ...(mobileImageUrl ? { mobileImageUrl } : removeMobile ? { mobileImageUrl: null } : {}),
        },
      });
      if (imageUrl) await deleteUpload(env().UPLOADS_DIR, previous.imageUrl);
      if ((mobileImageUrl || removeMobile) && previous.mobileImageUrl) await deleteUpload(env().UPLOADS_DIR, previous.mobileImageUrl);
    } else {
      await db().heroSlide.create({ data: { ...data, imageUrl: imageUrl!, mobileImageUrl: mobileImageUrl ?? null } });
    }
  } catch (error) {
    for (const url of saved) await deleteUpload(env().UPLOADS_DIR, url);
    return fromError(error);
  }
  refresh();
  return ok(id ? "Imagen del carrusel guardada." : "Imagen agregada al carrusel.");
}

export async function deleteSlideAction(id: string): Promise<ActionState> {
  assertId(id);
  await requireAdmin();
  try {
    const slide = await db().heroSlide.delete({ where: { id } });
    await deleteUpload(env().UPLOADS_DIR, slide.imageUrl);
    if (slide.mobileImageUrl) await deleteUpload(env().UPLOADS_DIR, slide.mobileImageUrl);
  } catch (error) {
    return fromError(error);
  }
  refresh();
  return ok("Imagen eliminada.");
}
