import { expect, IDS, setCart, test } from "./support/fixtures";

test.describe("catálogo", () => {
  test("la home tiene todos sus bloques", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".top-bar")).toContainText("Envío gratis desde $150.000");
    const header = page.locator(".site-header");
    await expect(header.getByRole("link", { name: /RDX Motos/ })).toBeVisible();
    await expect(header.getByRole("navigation", { name: "Menú principal" })).toBeVisible();
    await expect(header.getByRole("search")).toBeVisible();
    await expect(header.getByRole("link", { name: /Carrito/ })).toBeVisible();
    await expect(page.getByRole("region", { name: "Novedades" }).getByRole("img", { name: "Temporada de cascos" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Beneficios" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Destacados" })).toBeVisible();
    await expect(page.locator(".product-grid .product-card")).toHaveCount(3);
    await expect(page.getByRole("heading", { name: /newsletter/i })).toBeVisible();
    await expect(page.locator("footer")).toContainText("Políticas de envío");
  });

  test("el menú Productos lista categorías y subcategorías activas", async ({ page }) => {
    await page.goto("/");
    await page.locator(".nav-dropdown-trigger").focus(); // también se abre con teclado
    const panel = page.locator(".nav-dropdown-panel");
    await expect(panel).toBeVisible();
    for (const name of ["Cascos", "Integrales", "Rebatibles", "Indumentaria"]) {
      await expect(panel.getByRole("link", { name, exact: true })).toBeVisible();
    }
    await expect(panel.getByText("Categoría oculta")).toHaveCount(0);
  });

  test("el listado de una subcategoría muestra solo sus productos activos", async ({ page }) => {
    await page.goto("/productos/cascos/integrales");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Integrales");
    const names = await page.locator(".product-card-name").allInnerTexts();
    expect(names.sort()).toEqual(["Casco Agotado", "Casco Halcón RH5"]);
    await page.goto("/productos/cascos");
    expect((await page.locator(".product-card-name").allInnerTexts()).sort()).toEqual(["Casco Agotado", "Casco Halcón RH5", "Casco Hro H5"]);
  });

  test("la búsqueda encuentra por nombre y descripción, sin inactivos", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("searchbox", { name: "Buscar productos" }).fill("CUERO");
    await page.getByRole("searchbox", { name: "Buscar productos" }).press("Enter");
    await expect(page).toHaveURL(/\/buscar\?q=CUERO/);
    await expect(page.locator(".product-card-name")).toHaveText(["Guantes Touring"]);
    await page.goto("/buscar?q=casco");
    const names = await page.locator(".product-card-name").allInnerTexts();
    expect(names).toContain("Casco Halcón RH5");
    expect(names).not.toContain("Casco Inactivo");
  });

  test("un producto inactivo da 404 y no está en el sitemap", async ({ page, request }) => {
    const res = await page.goto("/producto/casco-inactivo");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "No encontramos esta página" })).toBeVisible();
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain("/producto/casco-halcon-rh5");
    expect(sitemap).not.toContain("casco-inactivo");
  });

  test("las URLs de producto de la tienda anterior redirigen a la ficha", async ({ page, request }) => {
    const res = await request.get("/productos/casco-halcon-rh5/", { maxRedirects: 0 });
    expect(res.status()).toBe(308);
    const old = await request.get("/productos/casco-halcon-rh5", { maxRedirects: 0 });
    expect(old.status()).toBe(308);
    expect(old.headers()["location"]).toBe("/producto/casco-halcon-rh5");
    await page.goto("/productos/casco-halcon-rh5/?variant=123");
    await expect(page).toHaveURL(/\/producto\/casco-halcon-rh5$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Casco Halcón RH5");
    // Las categorías siguen teniendo prioridad; un producto inactivo o inexistente da 404
    expect((await request.get("/productos/cascos", { maxRedirects: 0 })).status()).toBe(200);
    expect((await request.get("/productos/casco-inactivo", { maxRedirects: 0 })).status()).toBe(404);
    expect((await request.get("/productos/no-existe", { maxRedirects: 0 })).status()).toBe(404);
    expect((await request.get("/productos/cascos/casco-halcon-rh5", { maxRedirects: 0 })).status()).toBe(404);
  });

  test("un producto sin stock se ve como 'Sin stock' y sin botón de compra", async ({ page }) => {
    await page.goto("/productos/cascos/integrales");
    await expect(page.locator(".product-card", { hasText: "Casco Agotado" }).getByText("Sin stock")).toBeVisible();
    await page.goto("/producto/casco-agotado");
    await expect(page.locator(".product-out")).toHaveText("Sin stock");
    await expect(page.getByRole("button", { name: "Agregar al carrito" })).toHaveCount(0);
  });

  test("si estaba en el carrito, la cotización lo quita y avisa", async ({ page }) => {
    await setCart(page, [{ variantId: IDS.agotadoM, quantity: 1 }, { variantId: IDS.guantesM, quantity: 1 }]);
    await page.goto("/carrito");
    await expect(page.getByRole("status").filter({ hasText: "ya no está disponible" })).toContainText("Casco Agotado");
    await expect(page.locator(".cart-line")).toHaveCount(1);
  });
});

test.describe("ficha y tags", () => {
  test("precio anterior tachado y % OFF solo si es mayor", async ({ page }) => {
    await page.goto("/producto/casco-hro-h5");
    const info = page.locator(".product-info");
    await expect(info.locator(".price-current")).toHaveText("$95.000,00");
    await expect(info.locator(".price-compare")).toContainText("$115.000,00");
    await expect(info.locator(".price-off")).toHaveText("17% OFF");
    await page.goto("/producto/casco-halcon-rh5");
    await expect(page.locator(".product-info .price-compare")).toHaveCount(0);
    await expect(page.locator(".product-info .price-off")).toHaveCount(0);
  });

  test("badge con sus colores sobre la imagen y promo como texto", async ({ page }) => {
    await page.goto("/producto/casco-halcon-rh5");
    const badge = page.locator(".gallery .badge-circle", { hasText: "2X1" });
    await expect(badge).toBeVisible();
    await expect(badge).toHaveCSS("background-color", "rgb(204, 0, 0)");
    await expect(badge).toHaveCSS("color", "rgb(255, 255, 255)");
    await expect(page.locator(".product-info .promo-text")).toHaveText("¡Llevá 2 y pagá 1!");
  });

  test("el tag de una promoción vencida no se muestra", async ({ page }) => {
    await page.goto("/producto/casco-hro-h5");
    await expect(page.getByText("VIEJO")).toHaveCount(0);
    await page.goto("/productos");
    await expect(page.locator(".badge-circle", { hasText: "VIEJO" })).toHaveCount(0);
    await expect(page.locator(".product-card", { hasText: "Casco Halcón RH5" }).locator(".badge-circle")).toHaveText("2X1");
  });

  test("ficha y tarjetas sin descuento por medio de pago", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".product-grid")).not.toContainText(/transferencia|efectivo/i);
    await page.goto("/producto/casco-halcon-rh5");
    await expect(page.locator(".product-info")).not.toContainText(/pagando con|% OFF con|transferencia \(/i);
  });
});
