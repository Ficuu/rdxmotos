import { BUYER, expect, placeOrder, sql, test } from "./support/fixtures";

const PII = /Comprador de Prueba|comprador@example\.com|555-1234|Siempreviva/;

test.describe("seguimiento público", () => {
  test("el link abre el seguimiento, sin datos personales", async ({ page }) => {
    const { token } = await placeOrder(page);
    const res = await page.goto(`/seguimiento/${token}`);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pedido RDX-000001");
    await expect(page.locator(".step[aria-current=step]")).toContainText("Pedido recibido");
    await expect(page.locator(".steps .step")).toHaveCount(5);
    await expect(page.locator(".tracking-shipment")).toContainText("Todavía no despachamos el pedido");
    await expect(page.locator("main")).not.toContainText(PII);
    expect(await page.content()).not.toMatch(PII);
  });

  test("token inexistente o mal formado responde 404", async ({ page }) => {
    for (const token of ["abc", "a".repeat(43), "a".repeat(44), "%3Cscript%3E"]) {
      const res = await page.goto(`/seguimiento/${token}`);
      expect(res?.status(), token).toBe(404);
    }
  });

  test("número + email llevan al seguimiento, en cualquiera de los formatos", async ({ page }) => {
    const { token } = await placeOrder(page);
    for (const [number, email] of [
      ["RDX-000001", BUYER.email],
      ["rdx-1", BUYER.email.toUpperCase()],
      ["1", ` ${BUYER.email} `],
    ] as const) {
      await page.goto("/seguimiento");
      await page.getByLabel("Número de pedido").fill(number);
      await page.getByLabel("Email con el que compraste").fill(email);
      await page.getByRole("button", { name: "Ver estado" }).click();
      await page.waitForURL(`**/seguimiento/${token}`);
    }
  });

  test("una combinación incorrecta no dice cuál dato falló", async ({ page }) => {
    await placeOrder(page);
    for (const [number, email] of [
      ["RDX-000001", "otro@example.com"],
      ["RDX-000002", BUYER.email],
      ["cualquiera", BUYER.email],
    ] as const) {
      await page.goto("/seguimiento");
      await page.getByLabel("Número de pedido").fill(number);
      await page.getByLabel("Email con el que compraste").fill(email);
      await page.getByRole("button", { name: "Ver estado" }).click();
      await expect(page.locator(".alert[role=alert]")).toHaveText("No encontramos un pedido con ese número y ese email.");
      await expect(page).toHaveURL(/\/seguimiento$/);
    }
  });

  test("retiro en el local: los pasos terminan en Retirado", async ({ page }) => {
    const { token } = await placeOrder(page, { delivery: "PICKUP" });
    await page.goto(`/seguimiento/${token}`);
    await expect(page.locator(".steps .step")).toHaveText([/Pedido recibido/, /Pago confirmado/, /En preparación/, /Retirado/]);
    await expect(page.locator(".tracking-shipment")).toHaveCount(0);
  });

  test("un pedido cancelado lo dice", async ({ page }) => {
    const { token } = await placeOrder(page);
    await sql("UPDATE orders SET status = 'CANCELLED', cancelled_at = now()");
    await page.goto(`/seguimiento/${token}`);
    await expect(page.locator(".alert-error")).toContainText("Este pedido fue cancelado");
  });
});
