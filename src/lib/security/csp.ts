/**
 * Content Security Policy de las páginas. Los scripts solo corren con el nonce del pedido ('strict-dynamic'
 * deja cargar los chunks que esos scripts agregan): un script inyectado en el HTML no se ejecuta.
 * Los estilos en archivos y los <style> con nonce se permiten; los atributos style="" también, porque los
 * usan los colores de tags elegidos en el panel y next/image (no ejecutan código).
 */
export function contentSecurityPolicy(nonce: string, dev = false): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'nonce-${nonce}'`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ");
}

/** Para respuestas que no son páginas (API, imágenes subidas): no cargan nada. */
export const NON_PAGE_CSP = "default-src 'none'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'";

/** 128 bits aleatorios en base64, uno por pedido. */
export function generateNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}
