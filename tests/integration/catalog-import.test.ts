import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { importCatalog } from "@/lib/catalog-import/apply";
import { decodeCsv, parseCsv } from "@/lib/catalog-import/csv";
import { parseTiendanubeCatalog, type ImportProduct } from "@/lib/catalog-import/tiendanube";

/** Requiere la base de prueba de DATABASE_URL_TEST con las migraciones aplicadas. Borra sus datos. */
const url = process.env.DATABASE_URL_TEST;

const TABLES = ["order_items", "orders", "product_variants", "product_images", "products", "tags", "brands", "categories"];
const FIXTURE = path.resolve(import.meta.dirname, "../fixtures/tiendanube/productos.csv");
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

describe.skipIf(!url)("importador de catálogo contra PostgreSQL", () => {
  let db: PrismaClient;
  let work: string;
  let uploadsDir: string;
  let imagesDir: string;
  const products = () => parseTiendanubeCatalog(parseCsv(decodeCsv(readFileSync(FIXTURE)))).products;
  const uploaded = async () => (await readdir(path.join(uploadsDir, "products")).catch(() => [])).length;

  beforeAll(async () => {
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url! }) });
    work = await mkdtemp(path.join(tmpdir(), "catalog-import-"));
    uploadsDir = path.join(work, "uploads");
    imagesDir = path.join(work, "fotos");
    const rh5 = path.join(imagesDir, "casco-halcon-rh5-2x1");
    await mkdir(rh5, { recursive: true });
    await writeFile(path.join(rh5, "rojo-10.png"), PNG);
    await writeFile(path.join(rh5, "negro-2.png"), PNG);
    await writeFile(path.join(rh5, "detalle.png"), PNG);
    await writeFile(path.join(rh5, "notas.txt"), "no es una foto");
    // El identificador original (con espacio) también sirve como nombre de carpeta.
    await mkdir(path.join(imagesDir, "Campera Viento"));
    await writeFile(path.join(imagesDir, "Campera Viento", "frente.png"), PNG);
  });

  beforeEach(async () => {
    await db.$executeRawUnsafe(`TRUNCATE ${TABLES.map((t) => `"${t}"`).join(", ")} RESTART IDENTITY CASCADE`);
    await rm(uploadsDir, { recursive: true, force: true });
  });

  afterAll(async () => {
    await db.$executeRawUnsafe(`TRUNCATE ${TABLES.map((t) => `"${t}"`).join(", ")} RESTART IDENTITY CASCADE`);
    await db.$disconnect();
    await rm(work, { recursive: true, force: true });
  });

  it("sin --aplicar simula: muestra el resultado y no cambia la base ni guarda fotos", async () => {
    const summary = await importCatalog(db, products(), { apply: false, uploadsDir, imagesDir });
    expect(summary).toMatchObject({
      applied: false,
      productsCreated: 4,
      productsUpdated: 0,
      variantsCreated: 7,
      categoriesCreated: ["Cascos", "Cascos > Integrales", "Ofertas", "Indumentaria", "Indumentaria > Guantes", "Indumentaria > Camperas"],
      brandsCreated: ["Halcón", "LS2"],
      imagesAdded: 4,
      withoutImages: ["guantes-touring", "cubre-calzado"],
    });
    expect(summary.warnings.map((w) => w.message)).toEqual(['"notas.txt" no es una imagen JPG, PNG ni WEBP: no se carga.']);
    expect(await db.product.count()).toBe(0);
    expect(await db.category.count()).toBe(0);
    expect(await uploaded()).toBe(0);
  });

  it("con --aplicar carga productos, variantes, categorías, marcas y fotos con su color", async () => {
    const summary = await importCatalog(db, products(), { apply: true, uploadsDir, imagesDir });
    expect(summary).toMatchObject({ applied: true, productsCreated: 4, variantsCreated: 7, imagesAdded: 4 });

    const rh5 = await db.product.findUniqueOrThrow({
      where: { slug: "casco-halcon-rh5-2x1" },
      include: { brand: true, categories: { include: { parent: true } }, variants: { orderBy: { sortOrder: "asc" } }, images: { orderBy: { sortOrder: "asc" } } },
    });
    expect(rh5).toMatchObject({ name: "CASCO HALCÓN RH5 2X1", active: true, weightGrams: 1500, featured: false });
    expect(rh5.price.toString()).toBe("89990");
    expect(rh5.compareAtPrice?.toString()).toBe("179980");
    expect(rh5.brand?.slug).toBe("halcon");
    expect(rh5.categories.map((c) => [c.parent?.slug ?? null, c.slug]).sort((a, b) => a[1]!.localeCompare(b[1]!))).toEqual([
      ["cascos", "integrales"],
      [null, "ofertas"],
    ]);
    expect(rh5.variants.map((v) => [v.color, v.size, v.sku, v.stock])).toEqual([
      ["Negro", "M", "RH5-NM", 3],
      ["Negro", "L", "RH5-NL", 0],
      ["Rojo", "L", "RH5-RL", 1],
    ]);
    // Orden numérico por nombre de archivo y color según el nombre
    expect(rh5.images.map((i) => [i.color, i.alt])).toEqual([
      [null, "CASCO HALCÓN RH5 2X1"],
      ["Negro", "CASCO HALCÓN RH5 2X1 negro"],
      ["Rojo", "CASCO HALCÓN RH5 2X1 rojo"],
    ]);
    expect(rh5.images[0]!.url).toMatch(/^\/uploads\/products\/[a-z0-9]+-[0-9a-f]{16}\.png$/);
    expect(await uploaded()).toBe(4);

    const jacket = await db.product.findUniqueOrThrow({ where: { slug: "campera-viento" }, include: { images: true, variants: true } });
    expect(jacket).toMatchObject({ active: false });
    expect(jacket.images).toHaveLength(1);
    expect(jacket.variants).toMatchObject([{ color: null, size: null, stock: 2 }]);
    const gloves = await db.productVariant.findMany({ where: { product: { slug: "guantes-touring" } }, orderBy: { sortOrder: "asc" } });
    expect(gloves.map((v) => v.price?.toString() ?? null)).toEqual([null, "27000"]);
  });

  it("se puede volver a correr: actualiza sin duplicar, desactiva variantes que ya no están y no toca fotos, destacados ni tags", async () => {
    await importCatalog(db, products(), { apply: true, uploadsDir, imagesDir });
    await db.product.update({ where: { slug: "casco-halcon-rh5-2x1" }, data: { featured: true, sortOrder: 5 } });

    const changed: ImportProduct[] = products().map((p) =>
      p.slug === "casco-halcon-rh5-2x1"
        ? { ...p, price: "84990.00", variants: p.variants.filter((v) => v.color === "Negro").map((v) => ({ ...v, stock: v.stock + 10 })) }
        : p,
    );
    const summary = await importCatalog(db, changed, { apply: true, uploadsDir, imagesDir });
    expect(summary).toMatchObject({ productsCreated: 0, productsUpdated: 4, variantsCreated: 0, variantsUpdated: 6, variantsDeactivated: 1, imagesAdded: 0 });
    expect(summary.categoriesCreated).toEqual([]);
    expect(summary.brandsCreated).toEqual([]);

    expect(await db.product.count()).toBe(4);
    expect(await db.category.count()).toBe(6);
    expect(await db.productImage.count()).toBe(4);
    expect(await uploaded()).toBe(4);
    const rh5 = await db.product.findUniqueOrThrow({ where: { slug: "casco-halcon-rh5-2x1" }, include: { variants: { orderBy: { sortOrder: "asc" } } } });
    expect(rh5).toMatchObject({ featured: true, sortOrder: 5 });
    expect(rh5.price.toString()).toBe("84990");
    expect(rh5.variants.map((v) => [v.color, v.size, v.stock, v.active])).toEqual([
      ["Negro", "M", 13, true],
      ["Negro", "L", 10, true],
      ["Rojo", "L", 1, false],
    ]);
  });

  it("usa categorías y marcas que ya existen, evita slugs repetidos y no repite SKU de otros productos", async () => {
    const cascos = await db.category.create({ data: { name: "CASCOS", slug: "cascos-moto" } });
    await db.category.create({ data: { name: "Guantes", slug: "guantes" } });
    await db.brand.create({ data: { name: "ls2", slug: "ls-2" } });
    const other = await db.product.create({ data: { name: "Otro", slug: "otro", price: "1000" } });
    await db.productVariant.create({ data: { productId: other.id, sku: "GT-M", stock: 1 } });

    const summary = await importCatalog(db, products(), { apply: true, uploadsDir });
    expect(summary.categoriesCreated).toEqual(["Cascos > Integrales", "Ofertas", "Indumentaria", "Indumentaria > Guantes", "Indumentaria > Camperas"]);
    expect(summary.brandsCreated).toEqual(["Halcón"]);
    expect(summary.imagesAdded).toBe(0);
    expect(summary.warnings).toContainEqual({
      row: 5,
      slug: "guantes-touring",
      message: 'El SKU "GT-M" ya lo usa el producto "otro": la variante queda sin SKU.',
    });

    const integrales = await db.category.findFirstOrThrow({ where: { name: "Integrales" } });
    expect(integrales.parentId).toBe(cascos.id);
    // "guantes" ya era una categoría principal: la subcategoría lleva el slug del padre adelante
    const gloves = await db.category.findFirstOrThrow({ where: { name: "Guantes", parentId: { not: null } } });
    expect(gloves.slug).toBe("indumentaria-guantes");
    const touring = await db.product.findUniqueOrThrow({ where: { slug: "guantes-touring" }, include: { brand: true, variants: { orderBy: { sortOrder: "asc" } } } });
    expect(touring.brand?.slug).toBe("ls-2");
    expect(touring.variants.map((v) => v.sku)).toEqual([null, "GT-XL"]);
  });
});
