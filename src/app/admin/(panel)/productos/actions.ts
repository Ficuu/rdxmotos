"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fail, fromError, fromZodError, ok, type ActionState } from "@/lib/action-state";
import { formToObject, slugify, assertId } from "@/lib/admin/parse";
import { imageRowSchema, productSchema, variantGeneratorSchema, variantRowSchema } from "@/lib/admin/schemas";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { fromCents } from "@/lib/money";
import { deleteUpload, saveImage, UploadError } from "@/lib/uploads";

const MAX_IMAGES = 20;
const MAX_FILES_PER_UPLOAD = 5;

function refresh(productId?: string) {
  revalidatePath("/admin/productos");
  if (productId) revalidatePath(`/admin/productos/${productId}`);
  revalidatePath("/", "layout");
}

function productData(data: z.infer<typeof productSchema>) {
  return {
    name: data.name,
    slug: data.slug ?? slugify(data.name),
    description: data.description ?? null,
    brandId: data.brandId ?? null,
    price: fromCents(data.price),
    compareAtPrice: data.compareAtPrice === undefined ? null : fromCents(data.compareAtPrice),
    active: data.active,
    featured: data.featured,
    sortOrder: data.sortOrder ?? 0,
    weightGrams: data.weightGrams ?? null,
    lengthCm: data.lengthCm ?? null,
    widthCm: data.widthCm ?? null,
    heightCm: data.heightCm ?? null,
  };
}

export async function createProductAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const parsed = productSchema.safeParse(formToObject(formData, ["categoryIds", "tagIds"]));
  if (!parsed.success) return fromZodError(parsed.error);
  let id: string;
  try {
    const product = await db().product.create({
      data: {
        ...productData(parsed.data),
        categories: { connect: parsed.data.categoryIds.map((id) => ({ id })) },
        tags: { connect: parsed.data.tagIds.map((id) => ({ id })) },
        // Sin color ni talle: una variante única para poder cargar stock enseguida.
        variants: { create: { stock: 0 } },
      },
    });
    id = product.id;
  } catch (error) {
    return fromError(error);
  }
  refresh();
  redirect(`/admin/productos/${id}?creado=1`);
}

export async function updateProductAction(productId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  assertId(productId);
  await requireAdmin();
  const parsed = productSchema.safeParse(formToObject(formData, ["categoryIds", "tagIds"]));
  if (!parsed.success) return fromZodError(parsed.error);
  try {
    await db().product.update({
      where: { id: productId },
      data: {
        ...productData(parsed.data),
        categories: { set: parsed.data.categoryIds.map((id) => ({ id })) },
        tags: { set: parsed.data.tagIds.map((id) => ({ id })) },
      },
    });
  } catch (error) {
    return fromError(error);
  }
  refresh(productId);
  return ok("Producto guardado.");
}

export async function deleteProductAction(productId: string): Promise<ActionState> {
  assertId(productId);
  await requireAdmin();
  let images: { url: string }[];
  try {
    // Los pedidos conservan nombre y precio copiados; la referencia al producto queda en null.
    const deleted = await db().product.delete({ where: { id: productId }, include: { images: { select: { url: true } } } });
    images = deleted.images;
  } catch (error) {
    return fromError(error);
  }
  for (const image of images) await deleteUpload(env().UPLOADS_DIR, image.url);
  refresh();
  redirect("/admin/productos");
}

// ───────── Variantes ─────────

/** Crea las combinaciones color × talle que falten. */
export async function generateVariantsAction(productId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  assertId(productId);
  await requireAdmin();
  const parsed = variantGeneratorSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error);
  const colors: (string | null)[] = parsed.data.colors.length ? parsed.data.colors : [null];
  const sizes: (string | null)[] = parsed.data.sizes.length ? parsed.data.sizes : [null];
  if (colors.length * sizes.length > 200) return fail("Son demasiadas combinaciones (máximo 200).");
  try {
    const created = await db().$transaction(async (tx) => {
      const existing = await tx.productVariant.findMany({ where: { productId }, select: { color: true, size: true, sortOrder: true } });
      const key = (c: string | null, s: string | null) => `${c?.toLowerCase() ?? ""}|${s?.toLowerCase() ?? ""}`;
      const seen = new Set(existing.map((v) => key(v.color, v.size)));
      let sortOrder = existing.reduce((max, v) => Math.max(max, v.sortOrder), 0);
      const rows = [];
      for (const color of colors) {
        for (const size of sizes) {
          if (seen.has(key(color, size))) continue;
          seen.add(key(color, size));
          rows.push({ productId, color, size, stock: parsed.data.stock, sortOrder: ++sortOrder });
        }
      }
      if (rows.length) await tx.productVariant.createMany({ data: rows });
      // La variante única que se crea con el producto sobra cuando aparecen colores o talles.
      if (rows.some((r) => r.color || r.size)) {
        await tx.productVariant.deleteMany({ where: { productId, color: null, size: null, stock: 0, orderItems: { none: {} } } });
      }
      return rows.length;
    });
    refresh(productId);
    return ok(created ? `Se crearon ${created} variantes.` : "Esas combinaciones ya existían.");
  } catch (error) {
    return fromError(error);
  }
}

/** Guarda stock, precio, SKU y estado de todas las variantes del producto. */
export async function updateVariantsAction(productId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  assertId(productId);
  await requireAdmin();
  const variants = await db().productVariant.findMany({ where: { productId }, select: { id: true } });
  const fieldErrors: Record<string, string> = {};
  const updates = [];
  for (const { id } of variants) {
    const parsed = variantRowSchema.safeParse({
      sku: formData.get(`sku.${id}`) ?? "",
      stock: formData.get(`stock.${id}`) ?? "",
      price: formData.get(`price.${id}`) ?? "",
      active: formData.get(`active.${id}`),
      sortOrder: formData.get(`sortOrder.${id}`) ?? "",
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) fieldErrors[`${String(issue.path[0])}.${id}`] ??= issue.message;
      continue;
    }
    const v = parsed.data;
    updates.push(
      db().productVariant.update({
        where: { id },
        data: { sku: v.sku ?? null, stock: v.stock, price: v.price === undefined ? null : fromCents(v.price), active: v.active, sortOrder: v.sortOrder ?? 0 },
      }),
    );
  }
  if (Object.keys(fieldErrors).length) return fail("Revisá los campos marcados.", { fieldErrors });
  try {
    await db().$transaction(updates);
  } catch (error) {
    return fromError(error);
  }
  refresh(productId);
  return ok("Variantes guardadas.");
}

export async function deleteVariantAction(productId: string, variantId: string): Promise<ActionState> {
  assertId(productId);
  assertId(variantId);
  await requireAdmin();
  try {
    await db().productVariant.delete({ where: { id: variantId, productId } });
  } catch (error) {
    return fromError(error);
  }
  refresh(productId);
  return ok("Variante eliminada.");
}

// ───────── Imágenes ─────────

export async function uploadImagesAction(productId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  assertId(productId);
  await requireAdmin();
  const files = formData.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return fail("Elegí al menos una imagen.", { fieldErrors: { images: "Elegí al menos una imagen" } });
  if (files.length > MAX_FILES_PER_UPLOAD) return fail(`Subí hasta ${MAX_FILES_PER_UPLOAD} imágenes por vez.`);
  const current = await db().productImage.findMany({ where: { productId }, select: { sortOrder: true } });
  if (current.length + files.length > MAX_IMAGES) return fail(`Máximo ${MAX_IMAGES} imágenes por producto.`);
  const product = await db().product.findUnique({ where: { id: productId }, select: { name: true } });
  if (!product) return fail("Producto inexistente.");

  let sortOrder = current.reduce((max, i) => Math.max(max, i.sortOrder), 0);
  const saved: string[] = [];
  try {
    for (const file of files) saved.push(await saveImage(env().UPLOADS_DIR, "products", file));
    await db().productImage.createMany({
      data: saved.map((url) => ({ productId, url, alt: product.name, sortOrder: ++sortOrder })),
    });
  } catch (error) {
    for (const url of saved) await deleteUpload(env().UPLOADS_DIR, url);
    if (error instanceof UploadError) return fail(error.message, { fieldErrors: { images: error.message } });
    return fromError(error);
  }
  refresh(productId);
  return ok(files.length === 1 ? "Imagen subida." : `${files.length} imágenes subidas.`);
}

export async function updateImagesAction(productId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  assertId(productId);
  await requireAdmin();
  const images = await db().productImage.findMany({ where: { productId }, select: { id: true } });
  const fieldErrors: Record<string, string> = {};
  const updates = [];
  for (const { id } of images) {
    const parsed = imageRowSchema.safeParse({
      alt: formData.get(`alt.${id}`) ?? "",
      color: formData.get(`color.${id}`) ?? "",
      sortOrder: formData.get(`sortOrder.${id}`) ?? "",
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) fieldErrors[`${String(issue.path[0])}.${id}`] ??= issue.message;
      continue;
    }
    updates.push(
      db().productImage.update({
        where: { id },
        data: { alt: parsed.data.alt ?? "", color: parsed.data.color ?? null, sortOrder: parsed.data.sortOrder ?? 0 },
      }),
    );
  }
  if (Object.keys(fieldErrors).length) return fail("Revisá los campos marcados.", { fieldErrors });
  await db().$transaction(updates);
  refresh(productId);
  return ok("Imágenes guardadas.");
}

export async function deleteImageAction(productId: string, imageId: string): Promise<ActionState> {
  assertId(productId);
  assertId(imageId);
  await requireAdmin();
  try {
    const image = await db().productImage.delete({ where: { id: imageId, productId } });
    await deleteUpload(env().UPLOADS_DIR, image.url);
  } catch (error) {
    return fromError(error);
  }
  refresh(productId);
  return ok("Imagen eliminada.");
}
