/**
 * Carga en la base un catálogo leído de una planilla (ver `tiendanube.ts`).
 *
 * - Todo va en una sola transacción: si algo falla, no queda nada a medias.
 * - Sin `apply`, hace lo mismo y al final deshace la transacción: sirve para ver el resultado antes de cargar.
 * - Se puede volver a correr: los productos se buscan por slug, las variantes por color y talle, y las
 *   categorías y marcas por nombre. Las variantes que ya no están en la planilla se desactivan (no se borran,
 *   porque puede haber pedidos que las usan). Destacados, orden, tags e imágenes cargadas no se tocan.
 * - Fotos: de `imagesDir/<identificador>/`, solo para productos que todavía no tienen ninguna.
 */
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import type { PrismaClient } from "@/generated/prisma/client";
import { slugify } from "@/lib/admin/parse";
import { deleteUpload, detectImageType, MAX_IMAGE_BYTES, saveImage } from "@/lib/uploads";
import type { ImportProduct, ImportWarning } from "./tiendanube";

export type ImportOptions = {
  apply: boolean;
  uploadsDir: string;
  /** Carpeta con una subcarpeta por producto (nombre = identificador de URL) con sus fotos. */
  imagesDir?: string;
};

export type ImportSummary = {
  applied: boolean;
  productsCreated: number;
  productsUpdated: number;
  variantsCreated: number;
  variantsUpdated: number;
  variantsDeactivated: number;
  categoriesCreated: string[];
  brandsCreated: string[];
  imagesAdded: number;
  /** Productos visibles en la tienda que quedan sin fotos. */
  withoutImages: string[];
  warnings: ImportWarning[];
};

type CategoryRow = { id: string; name: string; slug: string; parentId: string | null };

type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];

class Rollback extends Error {}

const norm = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const variantKey = (color: string | null, size: string | null) => `${norm(color ?? "")}|${norm(size ?? "")}`;

function uniqueSlug(base: string, taken: Set<string>, prefix?: string): string {
  const candidates = [base, ...(prefix ? [`${prefix}-${base}`] : [])].map((c) => c.slice(0, 80));
  let slug = candidates.find((c) => !taken.has(c));
  for (let n = 2; !slug; n++) {
    const candidate = `${candidates[candidates.length - 1]!.slice(0, 76)}-${n}`;
    if (!taken.has(candidate)) slug = candidate;
  }
  taken.add(slug);
  return slug;
}

type ImageFile = { name: string; bytes: Uint8Array };

/** Fotos de la carpeta del producto, en orden de nombre ("foto-2" antes que "foto-10"). */
async function readImages(dir: string, product: ImportProduct, warn: (message: string) => void): Promise<ImageFile[]> {
  const candidates = [product.slug, product.sourceSlug].filter((s): s is string => Boolean(s));
  for (const name of candidates) {
    const folder = path.join(dir, name);
    const info = await stat(folder).catch(() => null);
    if (!info?.isDirectory()) continue;
    const files = (await readdir(folder)).filter((f) => !f.startsWith(".")).sort((a, b) => a.localeCompare(b, "es", { numeric: true }));
    const images: ImageFile[] = [];
    for (const file of files) {
      const full = path.join(folder, file);
      const fileInfo = await stat(full);
      if (!fileInfo.isFile()) continue;
      if (fileInfo.size > MAX_IMAGE_BYTES) {
        warn(`La foto "${file}" supera los 5 MB: no se carga. Achicala y volvé a correr el importador.`);
        continue;
      }
      const bytes = new Uint8Array(await readFile(full));
      if (!detectImageType(bytes)) {
        warn(`"${file}" no es una imagen JPG, PNG ni WEBP: no se carga.`);
        continue;
      }
      images.push({ name: file, bytes });
    }
    return images;
  }
  return [];
}

/** Color de la foto según su nombre de archivo: "negro-1.jpg" → "Negro", si el producto tiene ese color. */
function colorFromFileName(file: string, colors: string[]): string | null {
  const name = ` ${norm(file.replace(/\.[^.]+$/, ""))} `;
  const matches = colors.filter((c) => norm(c) && name.includes(` ${norm(c)} `));
  // Si hay más de uno ("rojo" y "rojo negro"), gana el más largo.
  return matches.sort((a, b) => norm(b).length - norm(a).length)[0] ?? null;
}

export async function importCatalog(db: PrismaClient, products: ImportProduct[], options: ImportOptions): Promise<ImportSummary> {
  const summary: ImportSummary = {
    applied: options.apply,
    productsCreated: 0,
    productsUpdated: 0,
    variantsCreated: 0,
    variantsUpdated: 0,
    variantsDeactivated: 0,
    categoriesCreated: [],
    brandsCreated: [],
    imagesAdded: 0,
    withoutImages: [],
    warnings: [],
  };
  const savedFiles: string[] = [];

  const run = async (tx: Tx) => {
    const categories = await tx.category.findMany({ select: { id: true, name: true, slug: true, parentId: true } });
    const categorySlugs = new Set(categories.map((c) => c.slug));
    const brands = await tx.brand.findMany({ select: { id: true, name: true, slug: true } });
    const brandSlugs = new Set(brands.map((b) => b.slug));

    const findCategory = (name: string, parentId: string | null) =>
      categories.find((c) => c.parentId === parentId && (norm(c.name) === norm(name) || c.slug === slugify(name)));

    const resolveCategory = async (pathNames: string[]): Promise<string> => {
      let parent: { id: string; slug: string } | null = null;
      for (const name of pathNames) {
        let found: CategoryRow | undefined = findCategory(name, parent?.id ?? null);
        if (!found) {
          const slug = uniqueSlug(slugify(name), categorySlugs, parent?.slug);
          const siblings = categories.filter((c) => c.parentId === (parent?.id ?? null)).length;
          const created: CategoryRow = await tx.category.create({
            data: { name, slug, parentId: parent?.id ?? null, sortOrder: siblings },
            select: { id: true, name: true, slug: true, parentId: true },
          });
          categories.push(created);
          summary.categoriesCreated.push(parent ? `${pathNames[0]} > ${name}` : name);
          found = created;
        }
        parent = found;
      }
      return parent!.id;
    };

    const resolveBrand = async (name: string): Promise<string> => {
      const found = brands.find((b) => norm(b.name) === norm(name) || b.slug === slugify(name));
      if (found) return found.id;
      const created = await tx.brand.create({ data: { name, slug: uniqueSlug(slugify(name) || "marca", brandSlugs) }, select: { id: true, name: true, slug: true } });
      brands.push(created);
      summary.brandsCreated.push(name);
      return created.id;
    };

    for (const product of products) {
      const warn = (message: string) => summary.warnings.push({ row: product.row, slug: product.slug, message });
      const categoryIds = [];
      for (const p of product.categories) categoryIds.push(await resolveCategory(p));
      const brandId = product.brand ? await resolveBrand(product.brand) : null;

      const data = {
        name: product.name,
        description: product.description,
        price: product.price,
        compareAtPrice: product.compareAtPrice,
        active: product.active,
        brandId,
        weightGrams: product.weightGrams,
        lengthCm: product.lengthCm,
        widthCm: product.widthCm,
        heightCm: product.heightCm,
      };
      const existing = await tx.product.findUnique({ where: { slug: product.slug }, select: { id: true, _count: { select: { images: true } } } });
      const saved = existing
        ? await tx.product.update({ where: { id: existing.id }, data: { ...data, categories: { set: categoryIds.map((id) => ({ id })) } }, select: { id: true } })
        : await tx.product.create({ data: { ...data, slug: product.slug, categories: { connect: categoryIds.map((id) => ({ id })) } }, select: { id: true } });
      if (existing) summary.productsUpdated++;
      else summary.productsCreated++;

      // Variantes: se liberan los SKU del producto para poder reasignarlos sin chocar entre sí.
      const current = await tx.productVariant.findMany({ where: { productId: saved.id }, select: { id: true, color: true, size: true } });
      if (current.length) await tx.productVariant.updateMany({ where: { productId: saved.id }, data: { sku: null } });
      const byKey = new Map(current.map((v) => [variantKey(v.color, v.size), v]));
      const kept = new Set<string>();
      for (const [index, variant] of product.variants.entries()) {
        let sku = variant.sku;
        if (sku) {
          const owner = await tx.productVariant.findUnique({ where: { sku }, select: { product: { select: { slug: true } } } });
          if (owner) {
            warn(`El SKU "${sku}" ya lo usa ${owner.product.slug === product.slug ? "otra variante de este producto" : `el producto "${owner.product.slug}"`}: la variante queda sin SKU.`);
            sku = null;
          }
        }
        const values = { sku, stock: variant.stock, price: variant.price, active: true, sortOrder: index };
        const match = byKey.get(variantKey(variant.color, variant.size));
        if (match) {
          await tx.productVariant.update({ where: { id: match.id }, data: { ...values, color: variant.color, size: variant.size } });
          kept.add(match.id);
          summary.variantsUpdated++;
        } else {
          await tx.productVariant.create({ data: { ...values, productId: saved.id, color: variant.color, size: variant.size } });
          summary.variantsCreated++;
        }
      }
      const stale = current.filter((v) => !kept.has(v.id)).map((v) => v.id);
      if (stale.length) {
        const { count } = await tx.productVariant.updateMany({ where: { id: { in: stale }, active: true }, data: { active: false } });
        summary.variantsDeactivated += count;
      }

      let imageCount = existing?._count.images ?? 0;
      if (options.imagesDir && imageCount === 0) {
        const files = await readImages(options.imagesDir, product, warn);
        const colors = [...new Set(product.variants.map((v) => v.color).filter((c): c is string => Boolean(c)))];
        for (const [index, file] of files.entries()) {
          const color = colorFromFileName(file.name, colors);
          const url = options.apply
            ? await saveImage(options.uploadsDir, "products", new File([file.bytes as Uint8Array<ArrayBuffer>], file.name))
            : `/uploads/products/simulacion-${index}`;
          if (options.apply) savedFiles.push(url);
          await tx.productImage.create({ data: { productId: saved.id, url, alt: color ? `${product.name} ${color.toLowerCase()}` : product.name, color, sortOrder: index } });
        }
        summary.imagesAdded += files.length;
        imageCount += files.length;
      }
      if (product.active && imageCount === 0) summary.withoutImages.push(product.slug);
    }
    if (!options.apply) throw new Rollback();
  };

  try {
    await db.$transaction(run, { maxWait: 10_000, timeout: 10 * 60_000 });
  } catch (error) {
    if (!(error instanceof Rollback)) {
      await Promise.all(savedFiles.map((url) => deleteUpload(options.uploadsDir, url)));
      throw error;
    }
  }
  return summary;
}
