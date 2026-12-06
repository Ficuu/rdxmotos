import { expect, IDS, login, placeOrder, setCart, sql, test, waitForQuote } from "./support/fixtures";
import { PRIVACY_TEMPLATE } from "../prisma/privacy-template";

const CODE_RE = /ARR-[A-HJKMNP-Z2-9]{8}/;

async function publishPrivacyPage(content = "## Privacidad\n\nTexto completo.") {
  await sql(
    `INSERT INTO pages (id, slug, title, content, published, updated_at)
     VALUES ('e2epagprivacidad', 'politica-de-privacidad', 'Política de privacidad', $1, true, now())`,
    [content],
  );
}

test.describe("botón de arrepentimiento", () => {
  for (const width of [360, 1366]) {
    test(`el link se ve en la barra superior desde la home a ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/");
      const link = page.locator(".top-bar").getByRole("link", { name: "BOTÓN DE ARREPENTIMIENTO" });
      await expect(link).toBeVisible();
      await expect(link).toBeInViewport();
      await link.click();
      await page.waitForURL("**/arrepentimiento");
      await expect(page.getByRole("heading", { level: 1, name: "Botón de arrepentimiento" })).toBeVisible();
    });
  }

  test("también está en el pie de página", async ({ page }) => {
    await page.goto("/productos");
    await expect(page.locator("footer").getByRole("link", { name: "Botón de arrepentimiento" })).toHaveAttribute("href", "/arrepentimiento");
  });

  test("se envía sin cuenta y muestra el código de gestión", async ({ page }) => {
    await page.goto("/arrepentimiento");
    await page.getByLabel("Nombre y apellido").fill("Lucía Fernández");
    await page.getByLabel("Email").fill("lucia@example.com");
    await page.getByRole("button", { name: "Enviar solicitud de arrepentimiento" }).click();
    await page.waitForURL(/\/arrepentimiento\/ARR-/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Recibimos tu solicitud de arrepentimiento");
    const code = page.url().split("/").pop()!;
    expect(code).toMatch(CODE_RE);
    await expect(page.locator(".withdrawal-code")).toContainText(code);
    // La página del código no muestra datos personales.
    await expect(page.locator("main")).not.toContainText("Lucía");
    await expect(page.locator("main")).not.toContainText("lucia@example.com");
    const [saved] = await sql<{ customer_name: string; order_id: string | null; status: string }>(
      "SELECT customer_name, order_id, status FROM withdrawal_requests WHERE code = $1",
      [code],
    );
    expect(saved).toEqual({ customer_name: "Lucía Fernández", order_id: null, status: "RECEIVED" });
  });

  test("marca los errores de validación sin perder lo cargado", async ({ page }) => {
    await page.goto("/arrepentimiento");
    await page.getByLabel("Nombre y apellido").fill("Lucía Fernández");
    await page.getByLabel("Email").fill("no-es-email");
    await page.getByRole("button", { name: "Enviar solicitud de arrepentimiento" }).click();
    await expect(page.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByLabel("Nombre y apellido")).toHaveValue("Lucía Fernández");
    expect(await sql("SELECT id FROM withdrawal_requests")).toHaveLength(0);
  });

  test("un código inexistente o mal formado da 404", async ({ page }) => {
    expect((await page.goto("/arrepentimiento/ARR-ABCDEFGH"))!.status()).toBe(404);
    expect((await page.goto("/arrepentimiento/cualquiera"))!.status()).toBe(404);
  });

  test("desde la página del pedido llega con el número cargado y queda vinculado en el panel", async ({ page }) => {
    const { number } = await placeOrder(page);
    await page.getByRole("complementary", { name: "Detalle del pedido" }).getByRole("link", { name: "Botón de arrepentimiento" }).click();
    await page.waitForURL(/\/arrepentimiento\?pedido=/);
    await expect(page.getByLabel("Número de pedido (opcional)")).toHaveValue(number);
    await page.getByLabel("Nombre y apellido").fill("Comprador de Prueba");
    await page.getByLabel("Email").fill("COMPRADOR@example.com");
    await page.getByRole("button", { name: "Enviar solicitud de arrepentimiento" }).click();
    await page.waitForURL(/\/arrepentimiento\/ARR-/);
    const code = page.url().split("/").pop()!;

    await login(page);
    await expect(page.locator(".stat", { hasText: "Arrepentimientos" }).locator("strong")).toHaveText("1");
    await page.goto("/admin/arrepentimientos");
    const row = page.getByRole("row", { name: new RegExp(code) });
    await expect(row).toContainText(number);
    await expect(row).toContainText("Recibida");

    await page.goto("/admin/pedidos");
    await page.getByRole("link", { name: number }).click();
    await page.waitForURL(/\/admin\/pedidos\/[^/]+$/);
    await expect(page.locator(".alert", { hasText: "pidió arrepentirse" })).toContainText(code);

    await page.locator(".alert").getByRole("link", { name: code }).click();
    await page.waitForURL(/\/admin\/arrepentimientos\/[^/]+$/);
    await page.getByLabel("Nota interna (opcional)").fill("Producto recibido, reintegro hecho.");
    await page.getByRole("button", { name: "Marcar como resuelta" }).click();
    await expect(page.locator("dl", { hasText: "Producto recibido, reintegro hecho." })).toBeVisible();
    await expect(page.locator(".admin-header .status")).toHaveText("Resuelta");
    const [saved] = await sql<{ status: string; resolved_by_id: string | null }>("SELECT status, resolved_by_id FROM withdrawal_requests");
    expect(saved!.status).toBe("RESOLVED");
    expect(saved!.resolved_by_id).not.toBeNull();
  });

  test("el pedido de otra persona no se vincula", async ({ page }) => {
    const { number } = await placeOrder(page);
    await page.goto(`/arrepentimiento?pedido=${number}`);
    await page.getByLabel("Nombre y apellido").fill("Otra Persona");
    await page.getByLabel("Email").fill("otra@example.com");
    await page.getByRole("button", { name: "Enviar solicitud de arrepentimiento" }).click();
    await page.waitForURL(/\/arrepentimiento\/ARR-/);
    const [saved] = await sql<{ order_id: string | null; order_number_input: string }>("SELECT order_id, order_number_input FROM withdrawal_requests");
    expect(saved).toEqual({ order_id: null, order_number_input: number });
  });

  test("limita los envíos repetidos desde una misma IP", async ({ page }) => {
    for (let i = 0; i < 5; i++) {
      await page.goto("/arrepentimiento");
      await page.getByLabel("Nombre y apellido").fill("Lucía Fernández");
      await page.getByLabel("Email").fill(`lucia${i}@example.com`);
      await page.getByRole("button", { name: "Enviar solicitud de arrepentimiento" }).click();
      await page.waitForURL(/\/arrepentimiento\/ARR-/);
    }
    await page.goto("/arrepentimiento");
    await page.getByLabel("Nombre y apellido").fill("Lucía Fernández");
    await page.getByLabel("Email").fill("lucia6@example.com");
    await page.getByRole("button", { name: "Enviar solicitud de arrepentimiento" }).click();
    await expect(page.locator(".alert[role=alert]")).toContainText(/intentos|WhatsApp/);
    expect(await sql("SELECT id FROM withdrawal_requests")).toHaveLength(5);
  });
});

test.describe("política de privacidad", () => {
  test("sin política publicada, los formularios avisan el uso de datos sin link", async ({ page }) => {
    await page.goto("/");
    const note = page.locator(".newsletter .privacy-note");
    await expect(note).toContainText("Usamos tu email solo para mandarte novedades");
    await expect(note.getByRole("link")).toHaveCount(0);
    await expect(page.locator("footer").getByRole("link", { name: "Política de privacidad" })).toHaveCount(0);
  });

  test("con la política publicada, el checkout y el arrepentimiento la enlazan", async ({ page }) => {
    await publishPrivacyPage();
    await setCart(page, [{ variantId: IDS.guantesM, quantity: 1 }]);
    for (const path of ["/", "/arrepentimiento", "/checkout"]) {
      await page.goto(path);
      if (path === "/checkout") await waitForQuote(page);
      await expect(page.locator(".privacy-note").getByRole("link", { name: /política de privacidad/i })).toHaveAttribute(
        "href",
        "/paginas/politica-de-privacidad",
      );
    }
    await page.goto("/paginas/politica-de-privacidad");
    await expect(page.getByRole("heading", { level: 1, name: "Política de privacidad" })).toBeVisible();
  });

  test("la plantilla no se puede publicar con datos sin completar", async ({ page }) => {
    await sql(
      `INSERT INTO pages (id, slug, title, content, published, updated_at)
       VALUES ('e2epagprivacidad', 'politica-de-privacidad', 'Política de privacidad', $1, false, now())`,
      [PRIVACY_TEMPLATE],
    );
    await login(page);
    await expect(page.locator(".alert-warning", { hasText: "La política de privacidad no está publicada" })).toBeVisible();
    await page.locator(".alert-warning").getByRole("link", { name: "Páginas" }).click();
    await page.waitForURL("**/admin/paginas/e2epagprivacidad");
    await page.getByLabel("Publicada").check();
    await page.getByRole("button", { name: /Guardar/ }).click();
    await expect(page.locator("#content-error")).toContainText("Completá los datos marcados");
    const [row] = await sql<{ published: boolean }>("SELECT published FROM pages WHERE id = 'e2epagprivacidad'");
    expect(row!.published).toBe(false);
    expect((await page.goto("/paginas/politica-de-privacidad"))!.status()).toBe(404);
  });
});
