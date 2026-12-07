import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, IDS, login, placeOrder, setCart, sql, test, waitForQuote } from "./support/fixtures";

const STORE_PAGES = ["/", "/productos", "/productos/cascos", "/producto/casco-halcon-rh5", "/buscar?q=casco", "/seguimiento", "/contacto", "/paginas/politicas-de-envio", "/arrepentimiento"];

// @axe-core/playwright trae sus propios tipos de playwright-core; la página es la misma en ejecución.
type AxePage = ConstructorParameters<typeof AxeBuilder>[0]["page"];

async function seriousViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page: page as unknown as AxePage }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id} (${v.impact}): ${v.help} → ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`);
}

async function orderAndAdminPaths(page: Page) {
  const { token } = await placeOrder(page);
  const [order] = await sql<{ id: string }>("SELECT id FROM orders");
  return { token, orderId: order!.id };
}

test.describe("accesibilidad", () => {
  test("axe sin problemas serios ni críticos en la tienda", async ({ page }) => {
    const found: Record<string, string[]> = {};
    for (const path of STORE_PAGES) {
      await page.goto(path);
      const v = await seriousViolations(page);
      if (v.length) found[path] = v;
    }
    await setCart(page, [{ variantId: IDS.guantesM, quantity: 1 }]);
    for (const path of ["/carrito", "/checkout"]) {
      await page.goto(path);
      await expect(page.locator(".summary-total")).toBeVisible();
      const v = await seriousViolations(page);
      if (v.length) found[path] = v;
    }
    const { token } = await orderAndAdminPaths(page);
    for (const path of [`/pedido/${token}`, `/seguimiento/${token}`]) {
      await page.goto(path);
      const v = await seriousViolations(page);
      if (v.length) found[path.replace(token, "<token>")] = v;
    }
    expect(found).toEqual({});
  });

  test("axe sin problemas serios ni críticos en el panel", async ({ page }) => {
    const { orderId } = await orderAndAdminPaths(page);
    const found: Record<string, string[]> = {};
    await page.goto("/admin/login");
    const loginViolations = await seriousViolations(page);
    if (loginViolations.length) found["/admin/login"] = loginViolations;
    await login(page);
    const [product] = await sql<{ id: string }>("SELECT id FROM products WHERE slug = 'casco-halcon-rh5'");
    for (const path of [
      "/admin",
      "/admin/pedidos",
      `/admin/pedidos/${orderId}`,
      "/admin/productos",
      `/admin/productos/${product!.id}`,
      "/admin/categorias",
      "/admin/tags",
      "/admin/promociones",
      "/admin/configuracion",
      "/admin/suscriptores",
      "/admin/arrepentimientos",
    ]) {
      await page.goto(path);
      const v = await seriousViolations(page);
      if (v.length) found[path.replace(orderId, "<id>").replace(product!.id, "<id>")] = v;
    }
    expect(found).toEqual({});
  });

  test("con teclado: saltar al contenido, elegir variante y agregar al carrito", async ({ page }) => {
    await page.goto("/producto/guantes-touring");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: /Saltar/ });
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#contenido$/);

    const size = page.getByRole("button", { name: "L", exact: true });
    await size.focus();
    await page.keyboard.press("Enter");
    await expect(size).toHaveAttribute("aria-pressed", "true");
    const add = page.getByRole("button", { name: "Agregar al carrito" });
    await add.focus();
    // El foco se ve (outline o box-shadow)
    const ring = await add.evaluate((el) => {
      const s = getComputedStyle(el);
      return (s.outlineStyle !== "none" && s.outlineWidth !== "0px") || s.boxShadow !== "none";
    });
    expect(ring).toBe(true);
    await page.keyboard.press("Space");
    await expect(page.locator(".header-cart")).toHaveAttribute("aria-label", "Carrito: 1 producto");
  });
});

test.describe("responsive", () => {
  for (const width of [360, 390, 768, 1024, 1366, 1920]) {
    test(`sin scroll horizontal a ${width} px`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      const { token, orderId } = await orderAndAdminPaths(page);
      await setCart(page, [{ variantId: IDS.rh5NegroM, quantity: 1 }, { variantId: IDS.guantesM, quantity: 2 }]);
      const overflow: string[] = [];
      const check = async (name: string, path: string, ready?: () => Promise<void>) => {
        await page.goto(path);
        if (ready) await ready();
        await page.evaluate(() => document.fonts.ready);
        const { scroll, client } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
        if (scroll > client) overflow.push(`${name}: ${scroll} > ${client}`);
        await info.attach(`${width}-${name}`, { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
      };
      await check("home", "/");
      await check("listado", "/productos");
      await check("ficha", "/producto/casco-halcon-rh5");
      await check("carrito", "/carrito", () => expect(page.locator(".summary-total")).toBeVisible());
      await check("checkout", "/checkout", () => waitForQuote(page));
      await check("pedido", `/pedido/${token}`);
      await check("seguimiento", `/seguimiento/${token}`);
      await check("arrepentimiento", "/arrepentimiento");
      await login(page);
      await check("panel-pedidos", "/admin/pedidos");
      await check("panel-pedido", `/admin/pedidos/${orderId}`);
      await check("panel-configuracion", "/admin/configuracion");
      expect(overflow).toEqual([]);
    });
  }
});

test.describe("seguridad", () => {
  test("cabeceras de seguridad en la tienda y el panel", async ({ request }) => {
    for (const path of ["/", "/producto/casco-halcon-rh5", "/admin/login", "/api/health"]) {
      const res = await request.get(path);
      const h = res.headers();
      expect(h["content-security-policy"], path).toContain("frame-ancestors 'none'");
      expect(h["content-security-policy"], path).toContain("object-src 'none'");
      expect(h["content-security-policy"], path).not.toContain("unsafe-eval");
      expect(h["content-security-policy"], path).not.toMatch(/script-src[^;]*unsafe-inline/);
      expect(h["x-frame-options"], path).toBe("DENY");
      expect(h["x-content-type-options"], path).toBe("nosniff");
      expect(h["referrer-policy"], path).toBe("strict-origin-when-cross-origin");
      expect(h["permissions-policy"], path).toContain("payment=()");
      expect(h["x-powered-by"], path).toBeUndefined();
      expect(h["strict-transport-security"], path).toBe("max-age=31536000");
    }
    // Cada página tiene su propio nonce.
    const nonce = async () => /'nonce-([^']+)'/.exec((await request.get("/")).headers()["content-security-policy"] ?? "")?.[1];
    const first = await nonce();
    expect(first).toBeTruthy();
    expect(await nonce()).not.toBe(first);
    const admin = await request.get("/admin/login");
    expect(admin.headers()["x-robots-tag"]).toBe("noindex, nofollow");
    expect(admin.headers()["cache-control"]).toContain("no-store");
  });

  test("la política de contenido no bloquea nada de la tienda ni del panel", async ({ page }) => {
    const violations: string[] = [];
    await page.addInitScript(() => {
      document.addEventListener("securitypolicyviolation", (e) => {
        (window as unknown as { __csp: string[] }).__csp ??= [];
        (window as unknown as { __csp: string[] }).__csp.push(`${e.violatedDirective} ${e.blockedURI}`);
      });
    });
    page.on("console", (msg) => {
      if (/content security policy|content-security-policy|refused to (load|execute|apply)/i.test(msg.text())) violations.push(msg.text());
    });
    const collect = async (label: string) => {
      await page.waitForLoadState("networkidle");
      const found = await page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? []);
      violations.push(...found.map((v) => `${label}: ${v}`));
    };
    for (const path of ["/", "/productos/cascos", "/producto/casco-halcon-rh5", "/buscar?q=casco", "/arrepentimiento"]) {
      await page.goto(path);
      await collect(path);
    }
    await setCart(page, [{ variantId: IDS.guantesM, quantity: 1 }]);
    await page.goto("/checkout");
    await waitForQuote(page);
    await collect("/checkout");
    const { token } = await placeOrder(page);
    await collect(`/pedido/${token}`);
    await page.goto(`/seguimiento/${token}`);
    await collect("/seguimiento");
    await login(page);
    for (const path of ["/admin/pedidos", "/admin/productos", "/admin/configuracion"]) {
      await page.goto(path);
      await collect(path);
    }
    expect(violations).toEqual([]);
  });

  test("robots.txt y noindex en páginas privadas", async ({ page, request }) => {
    const robots = await (await request.get("/robots.txt")).text();
    for (const path of ["/admin", "/checkout", "/pedido/", "/seguimiento/", "/carrito"]) expect(robots).toContain(`Disallow: ${path}`);
    const { token } = await placeOrder(page);
    for (const path of [`/pedido/${token}`, `/seguimiento/${token}`, "/checkout", "/carrito", "/admin/login"]) {
      await page.goto(path);
      await expect(page.locator('meta[name="robots"]'), path).toHaveAttribute("content", /noindex/);
    }
    await page.goto("/producto/casco-halcon-rh5");
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  });

  test("ni el HTML ni el JS servido contienen secretos ni llaman a terceros", async ({ page, baseURL }) => {
    const bodies: string[] = [];
    const external: string[] = [];
    const origin = new URL(baseURL!).origin;
    page.on("response", async (res) => {
      const url = res.url();
      if (new URL(url).origin !== origin) {
        external.push(url);
        return;
      }
      const type = res.headers()["content-type"] ?? "";
      if (/javascript|html|json|text\/x-component/.test(type)) bodies.push(await res.text().catch(() => ""));
    });
    await setCart(page, [{ variantId: IDS.guantesM, quantity: 1 }]);
    await page.goto("/checkout");
    await waitForQuote(page);
    await placeOrder(page);
    await login(page);
    await page.goto("/admin/configuracion");
    await page.goto("/admin/pedidos");
    expect(bodies.length).toBeGreaterThan(5);
    const all = bodies.join("\n");
    for (const secret of [
      "e2e-session-secret",
      "postgresql://",
      "DATABASE_URL",
      "SESSION_SECRET",
      "CORREO_API_KEY",
      "password_hash",
      "passwordHash",
      "$2a$",
      "$2b$",
    ]) {
      expect(all.includes(secret), secret).toBe(false);
    }
    expect(external).toEqual([]);
  });

  test("la página del pedido y el seguimiento no cachean en el navegador ni filtran el token", async ({ page }) => {
    const { token } = await placeOrder(page);
    const res = await page.request.get(`/pedido/${token}`);
    expect(res.headers()["cache-control"] ?? "").toMatch(/no-store|private|no-cache/);
    const html = await res.text();
    expect(html).not.toMatch(/<a [^>]*href="https?:\/\/(?!localhost)[^"]*\/pedido\//);
  });
});
