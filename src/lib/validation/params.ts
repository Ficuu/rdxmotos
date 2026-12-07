/** Formato de los slugs (URLs de productos, páginas, categorías y marcas): minúsculas, números y guiones. */
export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** true si el valor de la URL puede ser un slug. Lo que no lo es no llega a la base. */
export function isSlug(value: unknown): value is string {
  return typeof value === "string" && value.length <= 80 && SLUG_RE.test(value);
}
