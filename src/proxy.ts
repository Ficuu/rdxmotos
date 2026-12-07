import { NextResponse, type NextRequest } from "next/server";
import { contentSecurityPolicy, generateNonce } from "@/lib/security/csp";

const COOKIE = process.env.NODE_ENV === "production" ? "__Host-rdx_session" : "rdx_session";

/**
 * Corre antes de cada página:
 * - Genera el nonce del pedido y arma la Content Security Policy. Next lee el nonce de la cabecera del
 *   pedido y lo agrega a sus scripts; por eso todas las páginas se generan en cada pedido (ver layout raíz).
 * - Panel: sin cookie de sesión, al login. La validación real de la sesión (contra la base) la hacen el
 *   layout del panel y cada server action.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isAdmin = pathname === "/admin" || pathname.startsWith("/admin/");

  if (isAdmin && pathname !== "/admin/login" && !request.cookies.has(COOKIE)) {
    const url = request.nextUrl.clone();
    url.pathname = "/admin/login";
    url.search = "";
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }

  const csp = contentSecurityPolicy(generateNonce(), process.env.NODE_ENV === "development");
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  if (isAdmin) {
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return response;
}

export const config = {
  // Todo menos archivos estáticos, imágenes y la API, que no son páginas (tienen su propia CSP en next.config.ts).
  matcher: ["/((?!_next/static|_next/image|uploads/|api/|favicon\\.ico|icon\\.png|apple-icon\\.png).*)"],
};
