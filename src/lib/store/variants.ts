/** Selección de color y talle en la ficha de producto. */
export interface VariantOption {
  id: string;
  color: string | null;
  size: string | null;
  stock: number;
  price: number | null;
}

export interface ImageOption {
  id: string;
  url: string;
  alt: string;
  color: string | null;
}

const same = (a: string | null, b: string | null) => (a ?? "").toLowerCase() === (b ?? "").toLowerCase();

export function distinctValues(variants: VariantOption[], key: "color" | "size"): string[] {
  const out: string[] = [];
  for (const v of variants) {
    const value = v[key];
    if (value && !out.some((o) => same(o, value))) out.push(value);
  }
  return out;
}

/** Variante para un color y un talle. Si el producto no usa colores (o talles), ese valor se ignora. */
export function findVariant(variants: VariantOption[], color: string | null, size: string | null): VariantOption | null {
  const usesColor = variants.some((v) => v.color);
  const usesSize = variants.some((v) => v.size);
  if ((usesColor && !color) || (usesSize && !size)) return null;
  return variants.find((v) => (!usesColor || same(v.color, color)) && (!usesSize || same(v.size, size))) ?? null;
}

export function colorHasStock(variants: VariantOption[], color: string): boolean {
  return variants.some((v) => same(v.color, color) && v.stock > 0);
}

/** Un talle está disponible si hay stock para el color elegido (o para algún color si todavía no se eligió). */
export function sizeHasStock(variants: VariantOption[], color: string | null, size: string): boolean {
  return variants.some((v) => same(v.size, size) && (color === null || same(v.color, color)) && v.stock > 0);
}

/** Color inicial: el primero con stock. */
export function initialColor(variants: VariantOption[]): string | null {
  const colors = distinctValues(variants, "color");
  return colors.find((c) => colorHasStock(variants, c)) ?? colors[0] ?? null;
}

/** Talle inicial: si hay uno solo (con stock), se elige solo. */
export function initialSize(variants: VariantOption[], color: string | null): string | null {
  const sizes = distinctValues(variants, "size").filter((s) => sizeHasStock(variants, color, s));
  return sizes.length === 1 ? (sizes[0] ?? null) : null;
}

/** Imágenes del color elegido más las que no tienen color. Si no hay ninguna, todas. */
export function imagesForColor(images: ImageOption[], color: string | null): ImageOption[] {
  if (!color) return images;
  const filtered = images.filter((i) => !i.color || same(i.color, color));
  return filtered.length > 0 ? filtered : images;
}
