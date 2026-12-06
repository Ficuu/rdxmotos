import type { Page } from "@playwright/test";
import sharp from "sharp";
import { expect, login, sql, test } from "./support/fixtures";

const ok = (page: Page, text: string) => expect(page.getByRole("status").filter({ hasText: text })).toBeVisible();

async function png(color: string): Promise<Buffer> {
  return sharp({ create: { width: 400, height: 400, channels: 3, background: color } }).png().toBuffer();
}

test.describe("catálogo desde el panel", () => {
  test("categoría, producto con variantes, imágenes y tag llegan a la tienda", async ({ page }) => {
    await login(page);

    // Subcategoría nueva
    await page.goto("/admin/categorias");
    const catForm = page.locator("section", { has: page.getByRole("heading", { name: "Nueva categoría" }) });
    await catForm.getByLabel("Nombre").fill("Camperas");
    await catForm.getByLabel("Dentro de").selectOption({ label: "Indumentaria" });
    await catForm.getByRole("button", { name: "Crear categoría" }).click();
    await expect(page.locator("main")).toContainText("Camperas");

    // Tag tipo badge sin promoción
    await page.goto("/admin/tags");
    const tagForm = page.locator("section", { has: page.getByRole("heading", { name: "Nuevo tag" }) });
    await tagForm.getByLabel("Texto", { exact: true }).fill("NUEVO");
    await tagForm.getByRole("button", { name: "Crear tag" }).click();
    await expect(page.getByRole("link", { name: "NUEVO", exact: true })).toBeVisible();

    // Alta de producto
    await page.goto("/admin/productos/nuevo");
    await page.getByLabel("Nombre").fill("Campera Ruta");
    await page.getByLabel("Descripción").fill("Campera con protecciones.");
    await page.getByLabel("Marca").selectOption({ label: "LS2" });
    await page.getByLabel("Precio de lista").fill("120000");
    await page.getByLabel("Indumentaria › Camperas").check();
    await page.getByRole("group", { name: "Tags" }).getByLabel("NUEVO").check();
    await page.getByRole("button", { name: "Crear producto" }).click();
    await page.waitForURL(/\/admin\/productos\/[^/]+\?creado=1$/);

    // Variantes por color y talle, con precio propio
    await page.getByLabel("Colores").fill("Negro, Gris");
    await page.getByLabel("Talles").fill("M, L");
    await page.getByLabel("Stock inicial de cada una").fill("2");
    await page.getByRole("button", { name: "Crear variantes" }).click();
    // El aviso queda dentro de la sección, que se pliega al haber variantes: se verifica la tabla.
    const variantRow = (color: string, size: string) =>
      page
        .locator("tbody tr")
        .filter({ has: page.getByRole("cell", { name: color, exact: true }) })
        .filter({ has: page.getByRole("cell", { name: size, exact: true }) });
    await expect(page.locator("tbody tr")).toHaveCount(4);
    await variantRow("Gris", "L").getByLabel("Precio propio").fill("125000");
    await variantRow("Negro", "M").getByLabel("Stock").fill("0");
    await page.getByRole("button", { name: "Guardar variantes" }).click();
    await ok(page, "Variantes guardadas.");

    // Galería con orden editable; la primera es la principal
    await page.getByLabel("Subir imágenes").setInputFiles([
      { name: "frente.png", mimeType: "image/png", buffer: await png("#c00000") },
      { name: "espalda.png", mimeType: "image/png", buffer: await png("#0000c0") },
    ]);
    await page.getByRole("button", { name: "Subir", exact: true }).click();
    await ok(page, "2 imágenes subidas.");
    const figures = page.locator(".image-grid figure");
    await expect(figures).toHaveCount(2);
    await figures.nth(0).getByLabel("Texto alternativo").fill("Campera Ruta de frente");
    await figures.nth(0).getByLabel("Orden").fill("2");
    await figures.nth(1).getByLabel("Texto alternativo").fill("Campera Ruta de espalda");
    await figures.nth(1).getByLabel("Orden").fill("1");
    await page.getByRole("button", { name: "Guardar imágenes" }).click();
    await ok(page, "Imágenes guardadas.");

    // Tienda: menú, listado, tarjeta y ficha
    await page.goto("/");
    await expect(page.getByRole("navigation", { name: "Menú principal", exact: true }).locator('a[href="/productos/indumentaria/camperas"]')).toHaveText("Camperas");
    await page.goto("/productos/indumentaria/camperas");
    const card = page.locator(".product-card").filter({ hasText: "Campera Ruta" });
    await expect(card).toContainText("$120.000,00");
    await expect(card).toContainText("NUEVO");
    await expect(card.locator("img").first()).toHaveAttribute("alt", "Campera Ruta de espalda");
    const res = await page.request.get((await card.locator("img").first().getAttribute("src"))!);
    expect(res.status()).toBe(200);
    await card.getByRole("link").first().click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Campera Ruta");
    await page.getByRole("button", { name: "Negro" }).click();
    await expect(page.getByRole("button", { name: "M", exact: true })).toBeDisabled();
    await page.getByRole("button", { name: "Gris" }).click();
    await page.getByRole("button", { name: "L", exact: true }).click();
    await expect(page.locator(".product-info .price-current")).toHaveText("$125.000,00");
  });

  test("desactivar una categoría la saca del menú y su página da 404", async ({ page }) => {
    await login(page);
    await page.goto("/admin/categorias");
    await page.getByRole("link", { name: "Indumentaria", exact: true }).click();
    await page.waitForURL("**/admin/categorias/e2eindumentaria");
    await page.getByLabel("Visible en la tienda").uncheck();
    await page.getByRole("button", { name: "Guardar" }).click();
    await ok(page, "Categoría guardada.");
    await page.goto("/");
    await expect(page.getByRole("navigation", { name: "Menú principal", exact: true }).locator('a[href="/productos/indumentaria"]')).toHaveCount(0);
    expect((await page.goto("/productos/indumentaria"))?.status()).toBe(404);
  });

  test("una categoría con subcategorías no se elimina", async ({ page }) => {
    await login(page);
    await page.goto("/admin/categorias");
    await page.getByRole("link", { name: "Cascos", exact: true }).click();
    await page.waitForURL("**/admin/categorias/e2ecascos");
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Eliminar" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Tiene subcategorías: movelas o eliminalas primero." })).toBeVisible();
    expect((await sql("SELECT 1 FROM categories WHERE slug = 'cascos'")).length).toBe(1);
  });

  test("alta, edición y baja de marcas", async ({ page }) => {
    await login(page);
    await page.goto("/admin/marcas");
    const form = page.locator("section", { has: page.getByRole("heading", { name: "Nueva marca" }) });
    await form.getByLabel("Nombre").fill("Shaft");
    await form.getByRole("button", { name: "Crear marca" }).click();
    await page.getByRole("link", { name: "Shaft", exact: true }).click();
    await page.waitForURL(/\/admin\/marcas\/[^/]+$/);
    await page.getByLabel("Nombre").fill("Shaft Pro");
    await page.getByRole("button", { name: "Guardar" }).click();
    await ok(page, "Marca guardada.");
    await page.goto("/admin/marcas");
    await expect(page.getByRole("link", { name: "Shaft Pro", exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Shaft Pro", exact: true }).click();
    await page.waitForURL(/\/admin\/marcas\/[^/]+$/);
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Eliminar" }).click();
    await page.waitForURL("**/admin/marcas");
    await expect(page.getByRole("link", { name: "Shaft Pro", exact: true })).toHaveCount(0);
  });

  test("una página publicada sale en el pie, sin HTML ni links javascript:", async ({ page }) => {
    await login(page);
    await page.goto("/admin/paginas/nueva");
    await page.getByLabel("Título").fill("Cambios y devoluciones");
    await page.getByLabel("Contenido").fill("Tenés **30 días**.\n\n<b>negrita cruda</b> <script>alert(1)</script>\n\n[Escribinos](javascript:alert(1)) o [mirá envíos](/paginas/politicas-de-envio).");
    await page.getByLabel("Publicada").check();
    await page.getByRole("button", { name: "Crear página" }).click();
    await page.waitForURL((url) => /^\/admin\/paginas\/[^/]+$/.test(url.pathname) && !url.pathname.endsWith("/nueva"));

    await page.goto("/");
    await page.locator(".site-footer").getByRole("link", { name: "Cambios y devoluciones" }).click();
    await page.waitForURL("**/paginas/cambios-y-devoluciones");
    const body = page.locator("main");
    await expect(body.locator("strong")).toHaveText("30 días");
    await expect(body.locator("b, script")).toHaveCount(0);
    await expect(body.locator('a[href^="javascript:"]')).toHaveCount(0);
    await expect(body.getByRole("link", { name: "mirá envíos" })).toHaveAttribute("href", "/paginas/politicas-de-envio");
    expect((await page.goto("/paginas/borrador"))?.status()).toBe(404);
  });
});
