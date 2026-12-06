import type { Page } from "@playwright/test";
import sharp from "sharp";
import { expect, login, sql, test } from "./support/fixtures";

const ok = (page: Page, text: string) => expect(page.getByRole("status").filter({ hasText: text })).toBeVisible();

async function openProduct(page: Page, name: string) {
  await page.goto("/admin/productos");
  await page.getByRole("link", { name, exact: true }).click();
  await page.waitForURL(/\/admin\/productos\/[^/?]+$/);
}

test.describe("productos, páginas y carrusel desde el panel", () => {
  test("editar un producto se refleja en la tienda y ocultarlo da 404", async ({ page }) => {
    await login(page);
    await openProduct(page, "Casco Hro H5");
    await page.getByLabel("Nombre", { exact: true }).fill("Casco Hro H5 Sport");
    await page.getByLabel("Precio de lista").fill("99000");
    await page.getByRole("button", { name: "Guardar producto" }).click();
    await ok(page, "Producto guardado.");

    await page.goto("/producto/casco-hro-h5");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Casco Hro H5 Sport");
    await expect(page.locator(".product-info .price-current")).toHaveText("$99.000,00");

    await openProduct(page, "Casco Hro H5 Sport");
    await page.getByLabel("Visible en la tienda").uncheck();
    await page.getByRole("button", { name: "Guardar producto" }).click();
    await ok(page, "Producto guardado.");
    expect((await page.goto("/producto/casco-hro-h5"))?.status()).toBe(404);
  });

  test("eliminar un producto sin pedidos lo saca de la tienda y de la base", async ({ page }) => {
    await login(page);
    await openProduct(page, "Guantes Touring");
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Eliminar producto" }).click();
    await page.waitForURL("**/admin/productos");
    await expect(page.getByRole("link", { name: "Guantes Touring", exact: true })).toHaveCount(0);
    expect(await sql("SELECT 1 FROM products WHERE slug = 'guantes-touring'")).toHaveLength(0);
    expect((await page.goto("/producto/guantes-touring"))?.status()).toBe(404);
  });

  test("editar y despublicar una página", async ({ page }) => {
    await login(page);
    await page.goto("/admin/paginas");
    await page.getByRole("link", { name: "Políticas de envío", exact: true }).click();
    await page.waitForURL(/\/admin\/paginas\/[^/]+$/);
    await page.getByLabel("Contenido").fill("Despachamos en **24 horas hábiles**.");
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await ok(page, "Página guardada.");
    await page.goto("/paginas/politicas-de-envio");
    await expect(page.locator("main strong")).toHaveText("24 horas hábiles");

    await page.goBack();
    await page.getByLabel("Publicada").uncheck();
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await ok(page, "Página guardada.");
    expect((await page.goto("/paginas/politicas-de-envio"))?.status()).toBe(404);
    await page.goto("/");
    await expect(page.locator(".site-footer").getByRole("link", { name: "Políticas de envío" })).toHaveCount(0);
  });

  test("agregar una imagen al carrusel y ocultar otra", async ({ page }) => {
    await login(page);
    await page.goto("/admin/slides");
    const add = page.locator("section", { has: page.getByRole("heading", { name: "Agregar imagen" }) });
    await add.getByLabel("Imagen", { exact: true }).setInputFiles({
      name: "invierno.png",
      mimeType: "image/png",
      buffer: await sharp({ create: { width: 1920, height: 720, channels: 3, background: "#203040" } }).png().toBuffer(),
    });
    await add.getByLabel("Descripción de la imagen").fill("Ofertas de invierno");
    await add.getByLabel("Link (opcional)").fill("/productos");
    await add.getByRole("button", { name: "Agregar" }).click();
    await ok(page, "Imagen agregada al carrusel.");

    const existing = page.locator("section", { has: page.locator('input[value="Temporada de cascos"]') });
    await existing.getByLabel("Visible").uncheck();
    await existing.getByRole("button", { name: "Guardar", exact: true }).click();
    await ok(page, "Imagen del carrusel guardada.");

    await page.goto("/");
    const hero = page.getByRole("region", { name: "Novedades" });
    await expect(hero.getByRole("img", { name: "Ofertas de invierno" })).toBeVisible();
    await expect(hero.getByRole("img", { name: "Temporada de cascos" })).toHaveCount(0);
    await expect(hero.getByRole("link").filter({ has: page.getByRole("img", { name: "Ofertas de invierno" }) })).toHaveAttribute("href", "/productos");
  });

  test("con la sesión vencida, una acción del panel no cambia nada y lleva al login", async ({ page }) => {
    await login(page);
    await page.goto("/admin/configuracion");
    await sql("DELETE FROM admin_sessions");
    await page.getByLabel("Alias").fill("ALIAS.SIN.SESION");
    await page.getByRole("button", { name: "Guardar configuración" }).click();
    await page.waitForURL("**/admin/login**");
    const [s] = await sql<{ bank_alias: string }>("SELECT bank_alias FROM store_settings");
    expect(s!.bank_alias).toBe("PRUEBA.ALIAS.E2E");
  });
});
