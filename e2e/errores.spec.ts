import { expect, IDS, login, placeOrder, setCart, sql, test } from "./support/fixtures";

/** Saca una tabla de la vista de la app mientras corre `fn`, para provocar un error inesperado del servidor. */
async function withMissingTable(table: string, fn: () => Promise<void>): Promise<void> {
  await sql(`ALTER TABLE "${table}" RENAME TO "${table}_e2e_off"`);
  try {
    await fn();
  } finally {
    await sql(`ALTER TABLE "${table}_e2e_off" RENAME TO "${table}"`);
  }
}

const LEAKS = /store_settings|orders_e2e_off|prisma|postgres|relation|does not exist|stack|at .+\.js:\d+/i;

test.describe("manejo de errores", () => {
  test("un error de red al cotizar el carrito muestra un mensaje y la página sigue andando", async ({ page }) => {
    await setCart(page, [{ variantId: IDS.guantesM, quantity: 1 }]);
    // Las cotizaciones son POST a la misma página (server actions): se cortan como si no hubiera conexión
    await page.route("**/carrito", (route) => (route.request().method() === "POST" ? route.abort("internetdisconnected") : route.continue()));
    await page.goto("/carrito");
    await expect(page.locator("#contenido").getByRole("alert")).toHaveText("No pudimos actualizar el carrito. Revisá tu conexión.");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Carrito de compras");
    await expect(page.getByRole("navigation", { name: "Menú principal", exact: true })).toBeVisible();

    // Vuelve la conexión: "Reintentar" cotiza de nuevo y el aviso se va
    await page.unroute("**/carrito");
    await page.getByRole("button", { name: "Reintentar" }).click();
    await expect(page.locator(".summary-total")).toContainText("$");
    await expect(page.locator("#contenido").getByRole("alert")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Reintentar" })).toHaveCount(0);

    // En el checkout, lo mismo
    await page.route("**/checkout", (route) => (route.request().method() === "POST" ? route.abort("internetdisconnected") : route.continue()));
    await page.goto("/checkout");
    await expect(page.locator("#contenido").getByRole("alert")).toHaveText("No pudimos actualizar el carrito. Revisá tu conexión.");
    await expect(page.getByRole("button", { name: "Confirmar pedido" })).toBeVisible();
    await page.unroute("**/checkout");
    await page.getByRole("button", { name: "Reintentar" }).click();
    await expect(page.getByRole("button", { name: "Confirmar pedido" })).toBeEnabled();
  });

  test("un error inesperado en la tienda muestra un mensaje genérico, sin datos internos", async ({ page }) => {
    await withMissingTable("store_settings", async () => {
      const res = await page.goto("/");
      expect(res?.status()).toBe(500);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Algo salió mal");
      await expect(page.getByText("Probá de nuevo en unos minutos.")).toBeVisible();
      expect(await page.locator("body").innerText()).not.toMatch(LEAKS);
      expect(await res!.text()).not.toMatch(/store_settings|does not exist/);
    });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("Algo salió mal");
  });

  test("un error inesperado en el panel muestra un mensaje genérico, sin datos internos", async ({ page }) => {
    await login(page);
    await withMissingTable("orders", async () => {
      await page.goto("/admin/pedidos");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Algo salió mal");
      await expect(page.getByRole("button", { name: "Reintentar" })).toBeVisible();
      expect(await page.locator("body").innerText()).not.toMatch(LEAKS);
    });
  });

  test("superar el límite de la newsletter y del seguimiento muestra un mensaje claro", async ({ page }) => {
    await page.goto("/");
    for (let i = 1; i <= 6; i++) {
      await page.locator("#newsletter-email").fill(`limite${i}@example.com`);
      await page.getByRole("button", { name: "Suscribirme" }).click();
      await expect(page.locator(".newsletter [role=status], .newsletter [role=alert]")).toBeVisible();
    }
    await expect(page.locator(".newsletter").getByRole("alert")).toHaveText("Demasiados intentos. Probá más tarde.");
    expect(await sql("SELECT id FROM newsletter_subscribers")).toHaveLength(5);

    await page.goto("/seguimiento");
    for (let i = 1; i <= 31; i++) {
      await page.getByLabel("Número de pedido").fill(`RDX-${String(900000 + i)}`);
      await page.getByLabel("Email con el que compraste").fill("nadie@example.com");
      await page.getByRole("button", { name: "Ver estado" }).click();
      await expect(page.locator("#contenido").getByRole("alert")).toBeVisible();
    }
    await expect(page.locator("#contenido").getByRole("alert")).toHaveText("Demasiadas consultas. Probá en unos minutos.");
  });

  test("parámetros de URL inválidos dan 404 o se ignoran, sin romper la página", async ({ page, request }) => {
    expect((await request.get("/producto/Casco%20Raro")).status()).toBe(404);
    expect((await request.get("/paginas/politicas--de-envio")).status()).toBe(404);
    const filtered = await request.get("/productos?marca=%3Cscript%3E");
    expect(filtered.status()).toBe(200);
    expect(await filtered.text()).toContain("Casco Halcón RH5");
    expect((await request.get("/productos?marca=ls2&marca=hro")).status()).toBe(200);

    await placeOrder(page);
    await login(page);
    for (const path of ["/admin/pedidos/no%20es%20un%20id", "/admin/productos/%7B%7D", "/admin/tags/a.b"]) {
      expect((await page.goto(path))?.status(), path).toBe(404);
    }
    for (const path of ["/admin/pedidos?q=a&q=b", "/admin/productos?q=casco&q=x", "/admin/suscriptores?q=1&q=2"]) {
      expect((await page.goto(path))?.status(), path).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("Algo salió mal");
    }
    const [order] = await sql<{ id: string }>("SELECT id FROM orders LIMIT 1");
    await page.goto(`/admin/pedidos/${order!.id}?hecho=constructor`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^RDX-/);
    await expect(page.locator(".alert-success")).toHaveCount(0);
  });
});
