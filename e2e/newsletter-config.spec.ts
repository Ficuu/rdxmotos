import type { Page } from "@playwright/test";
import { expect, fillCustomer, IDS, login, placeOrder, setCart, sql, summaryText, test, waitForQuote } from "./support/fixtures";

async function subscribe(page: Page, email: string, name = "") {
  const form = page.locator(".newsletter-form");
  await form.getByLabel("Nombre (opcional)").fill(name);
  await form.getByLabel("Email").fill(email);
  await form.getByRole("button", { name: "Suscribirme" }).click();
}

test.describe("newsletter", () => {
  test("alta, email inválido, duplicado con otras mayúsculas y CSV", async ({ page }) => {
    await page.goto("/");
    await subscribe(page, "fan@example.com", "Fan");
    await expect(page.locator(".newsletter").getByRole("status")).toHaveText("¡Listo! Te vamos a avisar de las novedades.");

    await page.goto("/");
    await page.locator(".newsletter-form").getByLabel("Email").evaluate((el) => el.removeAttribute("type")); // saltear la validación del navegador
    await subscribe(page, "no-es-email");
    await expect(page.locator("#newsletter-email")).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator(".newsletter .field-error")).toBeVisible();

    await page.goto("/");
    await subscribe(page, "FAN@Example.com");
    await expect(page.locator(".newsletter .field-error")).toHaveText("Ya está suscripto");

    await sql("INSERT INTO newsletter_subscribers (id, email, name, created_at) VALUES ('e2esub', 'formula@example.com', '=1+2', now())");

    const rows = await sql<{ email: string; name: string | null }>("SELECT email, name FROM newsletter_subscribers ORDER BY created_at");
    expect(rows[0]).toEqual({ email: "fan@example.com", name: "Fan" });

    // Exportación CSV, sin fórmulas ejecutables
    await login(page);
    const res = await page.request.get("/admin/suscriptores/csv");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("text/csv");
    expect(res.headers()["content-disposition"]).toMatch(/attachment; filename="suscriptores-\d{4}-\d{2}-\d{2}\.csv"/);
    const csv = await res.text();
    expect(csv).toMatch(/^﻿?email,nombre,fecha_alta/);
    expect(csv).toContain("fan@example.com,Fan,");
    expect(csv).not.toMatch(/(^|,)=1\+2/m);
    expect(csv).toContain("'=1+2");
  });
});

test.describe("configuración", () => {
  const form = (page: Page) => page.locator("form", { has: page.getByRole("button", { name: "Guardar configuración" }) });
  const save = async (page: Page) => form(page).getByRole("button", { name: "Guardar configuración" }).click();

  test("efectivo sin retiro no se guarda", async ({ page }) => {
    await login(page);
    await page.goto("/admin/configuracion");
    await page.getByLabel("Ofrecer retiro en el local").uncheck();
    await save(page);
    await expect(page.locator("#cashEnabled-error")).toHaveText("El efectivo solo se ofrece con retiro en el local: activá el retiro.");
    const [s] = await sql<{ pickup_enabled: boolean }>("SELECT pickup_enabled FROM store_settings");
    expect(s!.pickup_enabled).toBe(true);
  });

  test("retiro sin dirección no se guarda", async ({ page }) => {
    await login(page);
    await page.goto("/admin/configuracion");
    await page.locator('[name="pickupAddress"]').fill("");
    await save(page);
    await expect(page.locator("#pickupAddress-error")).toHaveText("Indicá la dirección de retiro");
  });

  test("descuento habilitado sin porcentaje o fuera de rango no se guarda", async ({ page }) => {
    await login(page);
    await page.goto("/admin/configuracion");
    await page.locator('[name="transferDiscountPercent"]').fill("0");
    await save(page);
    await expect(page.locator("#transferDiscountPercent-error")).toHaveText("Indicá el porcentaje");
    await page.locator('[name="transferDiscountPercent"]').fill("120");
    await page.locator('[name="cashDiscountPercent"]').fill("-5");
    await save(page);
    await expect(page.locator("#transferDiscountPercent-error")).toHaveText("Máximo 100");
    await expect(page.locator("#cashDiscountPercent-error")).toHaveText("Mínimo 0");
    const [s] = await sql<{ t: string; c: string }>("SELECT transfer_discount_percent AS t, cash_discount_percent AS c FROM store_settings");
    expect(Number(s!.t)).toBe(10);
    expect(Number(s!.c)).toBe(15);
  });

  test("los cambios persisten, se ven en la tienda y no tocan pedidos viejos", async ({ page }) => {
    const { token } = await placeOrder(page, { items: [{ variantId: IDS.guantesM, quantity: 1 }], delivery: "PICKUP" });
    await login(page);
    await page.goto("/admin/configuracion");
    await page.getByLabel("Texto de la barra superior").fill("Cuotas sin interés");
    await page.getByLabel("Alias").fill("NUEVO.ALIAS.E2E");
    await page.locator('[name="transferDiscountPercent"]').fill("20");
    await page.getByLabel("Costo de envío").fill("9500");
    await page.getByLabel("Envío gratis desde (opcional)").fill("");
    await page.getByLabel("Cancelar pedidos impagos después de (horas)").fill("");
    await page.getByLabel("Horarios").fill("Sábados de 9 a 13");
    await page.getByLabel("Título 1").fill("Envíos a todo el país");
    await save(page);
    await expect(page.getByRole("status").filter({ hasText: "Configuración guardada." })).toBeVisible();

    await page.reload();
    await expect(page.getByLabel("Alias")).toHaveValue("NUEVO.ALIAS.E2E");
    await expect(page.getByLabel("Costo de envío")).toHaveValue(/^9\.?500(,00)?$/);
    await expect(page.getByLabel("Envío gratis desde (opcional)")).toHaveValue("");
    await expect(page.getByLabel("Cancelar pedidos impagos después de (horas)")).toHaveValue("");
    const [s] = await sql<{ expiry: number | null; threshold: string | null }>(
      "SELECT unpaid_order_expiry_hours AS expiry, free_shipping_threshold AS threshold FROM store_settings",
    );
    expect(s).toEqual({ expiry: null, threshold: null });

    await page.goto("/");
    await expect(page.locator(".top-bar")).toContainText("Cuotas sin interés");
    await expect(page.getByRole("region", { name: "Beneficios" })).toContainText("Envíos a todo el país");

    await setCart(page, [{ variantId: IDS.guantesM, quantity: 1 }]);
    await page.goto("/checkout");
    await waitForQuote(page);
    expect(await summaryText(page)).toBe("Subtotal $15.000,00 Descuento por transferencia (20%) −$3.000,00 Envío $9.500,00 Total $21.500,00");

    // El pedido anterior conserva el 10 % y el total congelado
    await page.goto(`/pedido/${token}`);
    expect(await summaryText(page)).toContain("Descuento por transferencia (10%) −$1.500,00");
    await expect(page.locator(".summary-total")).toContainText("$13.500,00");
    const [o] = await sql<{ p: string; expires_at: Date | null }>("SELECT payment_discount_percent AS p, expires_at FROM orders");
    expect(Number(o!.p)).toBe(10);
    expect(o!.expires_at).not.toBeNull();
  });
});

test.describe("rate limit del checkout", () => {
  test("el 11.º pedido en 10 minutos desde la misma IP se rechaza", async ({ page }) => {
    test.setTimeout(240_000);
    // Solo cuentan los intentos con datos válidos: corregir un campo no consume intentos.
    for (let i = 1; i <= 10; i++) await placeOrder(page, { items: [{ variantId: IDS.guantesM, quantity: 1 }], delivery: "PICKUP" });
    await setCart(page, [{ variantId: IDS.guantesM, quantity: 1 }]);
    await page.goto("/checkout");
    await fillCustomer(page);
    await page.getByLabel(/Retiro en el local/).check();
    await waitForQuote(page);
    await page.getByRole("button", { name: "Confirmar pedido" }).click();
    await expect(page.locator(".alert[role=alert]")).toContainText(/^Hiciste muchos pedidos seguidos\. Probá de nuevo en \d+ minutos?\.$/);
    expect(Number((await sql<{ n: string }>("SELECT count(*) AS n FROM orders"))[0]!.n)).toBe(10);
  });
});
