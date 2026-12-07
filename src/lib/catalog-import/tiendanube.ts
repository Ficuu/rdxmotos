/**
 * Planilla de productos exportada desde Tiendanube → productos, variantes, categorías y marcas de la tienda.
 *
 * Formato esperado (se reconoce por el nombre de cada columna, no por su posición):
 * - Una fila por variante. Todas las filas de un producto repiten el "Identificador de URL"; nombre, categorías,
 *   descripción y demás datos del producto vienen en la primera.
 * - Variantes en "Nombre de propiedad N" / "Valor de propiedad N" (N = 1 a 3).
 * - Categorías separadas por coma y subcategorías con ">": "Cascos > Integrales, Ofertas".
 * - La exportación no incluye las fotos.
 */
import { parseMoneyInput, slugify } from "@/lib/admin/parse";
import { fromCents, type Cents } from "@/lib/money";
import { isSlug } from "@/lib/validation/params";
import { htmlToMarkdown } from "./html";

export type ImportVariant = {
  color: string | null;
  size: string | null;
  sku: string | null;
  stock: number;
  /** Precio propio de la variante (decimal), o null si usa el del producto. */
  price: string | null;
};

export type ImportProduct = {
  /** Fila de la planilla (contando el encabezado como 1) donde empieza el producto. */
  row: number;
  slug: string;
  /** Identificador original, si hubo que corregirlo para que sea un slug válido. */
  sourceSlug: string | null;
  name: string;
  description: string | null;
  price: string;
  compareAtPrice: string | null;
  active: boolean;
  brand: string | null;
  /** Rutas de categoría: [categoría] o [categoría, subcategoría]. */
  categories: string[][];
  weightGrams: number | null;
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  variants: ImportVariant[];
};

export type ImportWarning = { row: number | null; slug: string | null; message: string };

export type ParsedCatalog = { products: ImportProduct[]; warnings: ImportWarning[] };

export class CatalogFormatError extends Error {}

export type ParseOptions = {
  /** Stock que se carga cuando Tiendanube no lo limita (celda vacía). */
  unlimitedStock?: number;
};

const norm = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const COLUMNS = {
  slug: "identificador de url",
  name: "nombre",
  categories: "categorias",
  price: "precio",
  promoPrice: "precio promocional",
  weight: "peso kg",
  height: "alto cm",
  width: "ancho cm",
  depth: "profundidad cm",
  stock: "stock",
  sku: "sku",
  visible: "mostrar en tienda",
  freeShipping: "envio sin cargo",
  description: "descripcion",
  brand: "marca",
} as const;

/** Columnas que existen en la exportación pero no tienen equivalente en la tienda nueva. */
const IGNORED = new Set([
  "codigo de barras",
  "tags",
  "titulo para seo",
  "descripcion para seo",
  "producto fisico",
  "mpn numero de pieza del fabricante",
  "sexo",
  "rango de edad",
  "costo",
]);

const MAX_STOCK = 100_000;
const YES = new Set(["si", "s", "yes", "true", "1", "x"]);
const NO = new Set(["no", "n", "false", "0"]);

type Row = { line: number; get: (key: keyof typeof COLUMNS) => string; property: (kind: "name" | "value", n: number) => string };

function readHeader(header: string[]): { rowOf: (cells: string[], line: number) => Row; unknown: string[] } {
  const index = new Map<string, number>();
  header.forEach((h, i) => {
    const key = norm(h);
    if (key && !index.has(key)) index.set(key, i);
  });
  const missing = (["slug", "price"] as const).filter((k) => !index.has(COLUMNS[k]));
  if (missing.length) {
    throw new CatalogFormatError(
      `La planilla no parece una exportación de productos de Tiendanube: faltan las columnas ${missing.map((k) => `"${k === "slug" ? "Identificador de URL" : "Precio"}"`).join(" y ")}.`,
    );
  }
  const known = new Set<string>([...Object.values(COLUMNS), ...IGNORED]);
  const unknown = header.filter((h) => {
    const key = norm(h);
    return key && !known.has(key) && !/^(nombre|valor) de propiedad \d$/.test(key);
  });
  const cell = (cells: string[], key: string) => {
    const i = index.get(key);
    return i === undefined ? "" : (cells[i] ?? "").trim();
  };
  return {
    unknown,
    rowOf: (cells, line) => ({
      line,
      get: (key) => cell(cells, COLUMNS[key]),
      property: (kind, n) => cell(cells, `${kind === "name" ? "nombre" : "valor"} de propiedad ${n}`),
    }),
  };
}

type PropertyKind = "color" | "size" | "other";

function propertyKind(name: string): PropertyKind {
  const key = norm(name);
  if (/^colou?r(es)?$/.test(key)) return "color";
  if (/^(talles?|tallas?|tamanos?|medidas?|sizes?)\b/.test(key)) return "size";
  return "other";
}

function parseInteger(raw: string): number | null {
  const text = raw.replace(/\s/g, "");
  if (!/^-?\d+([.,]0+)?$/.test(text)) return null;
  return parseInt(text, 10);
}

function parseDecimal(raw: string): number | null {
  const text = raw.replace(/\s/g, "").replace(",", ".");
  if (!text || !/^\d+(\.\d+)?$/.test(text)) return null;
  return Number(text);
}

function yesNo(raw: string, fallback: boolean): boolean {
  const key = norm(raw);
  if (YES.has(key)) return true;
  if (NO.has(key)) return false;
  return fallback;
}

function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase("es-AR") + text.slice(1);
}

export function parseTiendanubeCatalog(rows: string[][], options: ParseOptions = {}): ParsedCatalog {
  const unlimitedStock = options.unlimitedStock ?? 0;
  const warnings: ImportWarning[] = [];
  if (rows.length === 0) throw new CatalogFormatError("La planilla está vacía.");
  const { rowOf, unknown } = readHeader(rows[0]!);
  if (unknown.length) {
    warnings.push({ row: 1, slug: null, message: `Columnas que no se reconocen y se ignoran: ${unknown.map((u) => `"${u}"`).join(", ")}.` });
  }

  // Agrupa las filas por producto, en el orden de la planilla.
  const groups = new Map<string, Row[]>();
  rows.slice(1).forEach((cells, i) => {
    const row = rowOf(cells, i + 2);
    const slug = row.get("slug");
    if (!slug) {
      warnings.push({ row: row.line, slug: null, message: "Fila sin \"Identificador de URL\": se ignora." });
      return;
    }
    const group = groups.get(slug);
    if (group) group.push(row);
    else groups.set(slug, [row]);
  });

  const products: ImportProduct[] = [];
  const usedSlugs = new Set<string>();
  const unlimited: string[] = [];
  const freeShipping: string[] = [];

  for (const [sourceSlug, group] of groups) {
    const first = group[0]!;
    const warn = (message: string, row: number | null = first.line) => warnings.push({ row, slug: sourceSlug, message });
    const firstOf = (key: keyof typeof COLUMNS) => group.map((r) => r.get(key)).find((v) => v !== "") ?? "";

    let slug = sourceSlug;
    if (!isSlug(slug)) {
      slug = slugify(sourceSlug);
      if (!slug) {
        warn(`El identificador "${sourceSlug}" no sirve como URL: el producto no se importa.`);
        continue;
      }
      warn(`El identificador "${sourceSlug}" no es una URL válida: se usa "${slug}". La URL vieja no se va a redirigir sola.`);
    }
    if (usedSlugs.has(slug)) {
      warn(`El identificador "${slug}" ya lo usa otro producto de la planilla: este no se importa.`);
      continue;
    }

    const name = firstOf("name");
    if (name.length < 2 || name.length > 120) {
      warn(name ? `El nombre tiene ${name.length} caracteres (de 2 a 120): el producto no se importa.` : "Producto sin nombre: no se importa.");
      continue;
    }
    if (/\b\d\s*x\s*\d\b/i.test(name)) {
      warn(
        `"${name}" parece una promoción (por ejemplo 2x1). Acá cada producto es una unidad y la promoción se arma en el panel: revisá nombre, precio y talles.`,
      );
    }

    // Nombres de las propiedades: vienen en la primera fila; si alguna variante los repite, se usan los suyos.
    const propertyNames = [1, 2, 3].map((n) => group.map((r) => r.property("name", n)).find((v) => v !== "") ?? "");
    const kinds = propertyNames.map((p) => (p ? propertyKind(p) : null));
    const others = propertyNames.filter((p, i) => p && kinds[i] === "other");
    if (others.length) {
      const target = kinds.includes("size") && kinds.includes("color") ? "se suma al talle" : kinds.includes("size") ? "se carga como color" : "se carga como talle";
      warn(`La propiedad ${others.map((o) => `"${o}"`).join(" y ")} no es color ni talle: ${target}.`);
    }

    let failed = false;
    type Priced = ImportVariant & { list: Cents; effective: Cents; promo: boolean; line: number };
    const variants: Priced[] = [];
    const seen = new Set<string>();
    for (const row of group) {
      let color = null as string | null;
      const sizeParts: string[] = [];
      const extra: string[] = [];
      for (let i = 0; i < 3; i++) {
        const value = row.property("value", i + 1);
        if (!value || !propertyNames[i]) continue;
        if (kinds[i] === "color") color = capitalize(value);
        else if (kinds[i] === "size") sizeParts.push(value);
        else extra.push(value);
      }
      for (const value of extra) {
        if (!kinds.includes("color") && kinds.includes("size") && color === null) color = capitalize(value);
        else sizeParts.push(value);
      }
      const size = sizeParts.length ? sizeParts.join(" / ") : null;
      if ((color?.length ?? 0) > 40 || (size?.length ?? 0) > 40) {
        warn(`Variante con color o talle de más de 40 caracteres: el producto no se importa.`, row.line);
        failed = true;
        break;
      }
      const key = `${norm(color ?? "")}|${norm(size ?? "")}`;
      if (seen.has(key)) {
        warn(`Variante repetida (${[color, size].filter(Boolean).join(", ") || "sin propiedades"}): se usa la primera.`, row.line);
        continue;
      }
      seen.add(key);

      const priceText = row.get("price") || first.get("price");
      const list = parseMoneyInput(priceText);
      if (list === null || list <= 0) {
        warn(`Precio "${priceText}" inválido: el producto no se importa.`, row.line);
        failed = true;
        break;
      }
      const promoText = row.get("promoPrice");
      const promo = promoText && promoText !== "-" ? parseMoneyInput(promoText) : null;
      if (promoText && promoText !== "-" && promo === null) warn(`Precio promocional "${promoText}" inválido: se ignora.`, row.line);
      const onSale = promo !== null && promo > 0 && promo < list;
      if (promo !== null && !onSale) warn(`El precio promocional no es menor que el precio: se ignora.`, row.line);

      const stockText = row.get("stock");
      let stock: number;
      if (stockText === "") {
        stock = unlimitedStock;
        if (!unlimited.includes(slug)) unlimited.push(slug);
      } else {
        const parsed = parseInteger(stockText);
        if (parsed === null) warn(`Stock "${stockText}" inválido: se carga 0.`, row.line);
        stock = Math.min(Math.max(parsed ?? 0, 0), MAX_STOCK);
      }

      const sku = row.get("sku").slice(0, 60) || null;
      variants.push({ color, size, sku, stock, price: null, list, effective: onSale ? promo! : list, promo: onSale, line: row.line });
    }
    if (failed || variants.length === 0) continue;

    // Precio del producto: el de la primera variante. Las que cuestan distinto llevan precio propio.
    const base = variants[0]!;
    const compareAt = base.promo ? base.list : null;
    if (variants.some((v) => (v.promo ? v.list : null) !== compareAt)) {
      warn("Las variantes tienen precios anteriores distintos: acá el precio tachado es uno solo por producto y se usa el de la primera.");
    }
    for (const v of variants) v.price = v.effective === base.effective ? null : fromCents(v.effective);

    const rawDescription = firstOf("description");
    let description: string | null = null;
    if (rawDescription) {
      if (/<[a-z!/]/i.test(rawDescription)) {
        const { markdown, removedMedia } = htmlToMarkdown(rawDescription);
        description = markdown || null;
        if (removedMedia) warn(`La descripción tenía ${removedMedia === 1 ? "una imagen o video" : `${removedMedia} imágenes o videos`} incrustados: se quitaron.`);
      } else {
        description = rawDescription.replace(/\r\n?/g, "\n").trim();
      }
      if (description && description.length > 20_000) {
        description = description.slice(0, 20_000);
        warn("La descripción supera los 20.000 caracteres: se recortó.");
      }
    }

    const categories: string[][] = [];
    for (const entry of firstOf("categories").split(",")) {
      const path = entry
        .split(">")
        .map((p) => p.trim())
        .filter(Boolean);
      if (!path.length) continue;
      if (path.length > 2) warn(`La categoría "${path.join(" > ")}" tiene más de dos niveles: se usa "${path.slice(0, 2).join(" > ")}".`);
      const kept = path.slice(0, 2).map((p) => p.slice(0, 80));
      if (kept.some((p) => p.length < 2 || !slugify(p))) {
        warn(`La categoría "${path.join(" > ")}" tiene un nombre inválido: se ignora.`);
        continue;
      }
      if (!categories.some((c) => c.join(">") === kept.join(">"))) categories.push(kept);
    }
    if (!categories.length) warn("Producto sin categoría: no va a aparecer en los listados por categoría.");

    const brand = firstOf("brand").slice(0, 80) || null;
    const weightKg = parseDecimal(firstOf("weight"));
    const cm = (key: "height" | "width" | "depth") => {
      const value = parseDecimal(firstOf(key));
      return value === null || value <= 0 ? null : Math.max(1, Math.round(value));
    };
    if (yesNo(firstOf("freeShipping"), false)) freeShipping.push(slug);

    usedSlugs.add(slug);
    products.push({
      row: first.line,
      slug,
      sourceSlug: slug === sourceSlug ? null : sourceSlug,
      name,
      description,
      price: fromCents(base.effective),
      compareAtPrice: compareAt === null ? null : fromCents(compareAt),
      active: yesNo(first.get("visible"), true),
      brand,
      categories,
      weightGrams: weightKg && weightKg > 0 ? Math.min(Math.round(weightKg * 1000), 100_000) : null,
      lengthCm: cm("depth"),
      widthCm: cm("width"),
      heightCm: cm("height"),
      variants: variants.map(({ color, size, sku, stock, price }) => ({ color, size, sku, stock, price })),
    });
  }

  if (unlimited.length) {
    warnings.push({
      row: null,
      slug: null,
      message: `${unlimited.length} producto(s) con stock sin límite en Tiendanube; se cargó ${unlimitedStock}: ${unlimited.join(", ")}.`,
    });
  }
  if (freeShipping.length) {
    warnings.push({
      row: null,
      slug: null,
      message: `${freeShipping.length} producto(s) tenían "Envío sin cargo"; acá el envío gratis es por monto mínimo y se configura en el panel: ${freeShipping.join(", ")}.`,
    });
  }
  return { products, warnings };
}
