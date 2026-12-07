import type { Page } from "@playwright/test";
import { BUYER, expect, IDS, login, placeOrder, sql, test } from "./support/fixtures";

async function stockOf(id: string): Promise<number> {
  const [row] = await sql<{ stock: number }>("SELECT stock FROM product_variants WHERE id = $1", [id]);
  return row!.stock;
}

async function openOrder(page: Page, number: string) {
  await page.goto("/admin/pedidos");
  await page.getByRole("link", { name: number }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(number);
}

const history = (page: Page) => page.locator(".timeline li");
const badge = (page: Page) => page.locator(".admin-header .status");

test.describe("panel de pedidos", () => {
  test("transferencia con envío: pago, preparación, despacho manual y entrega", async ({ page }) => {
    const { number, token } = await placeOrder(page, { items: [{ variantId: IDS.rh5NegroM, quantity: 2 }] });
    expect(await stockOf(IDS.rh5NegroM)).toBe(3);
    await login(page);
    await openOrder(page, number);

    // Comprador, entrega, productos con color y talle, totales
    const main = page.locator("main");
    await expect(main).toContainText(BUYER.name);
    await expect(main).toContainText(BUYER.email);
    await expect(main).toContainText(BUYER.phone);
    await expect(main).toContainText("Avenida Siempreviva 742");
    await expect(page.locator("table").first()).toContainText("Negro");
    await expect(page.locator("table").first()).toContainText("M");
    await expect(badge(page)).toHaveText("Pendiente de pago");

    // Confirmar pago con número de operación; el stock baja
    await page.getByLabel("Número de operación").fill("OP-778899");
    await page.getByLabel("Nota", { exact: true }).first().fill("Acreditado en el banco");
    await page.getByRole("button", { name: "Confirmar pago" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Pago confirmado. Se descontó el stock." })).toBeVisible();
    await expect(badge(page)).toHaveText("Pagado");
    expect(await stockOf(IDS.rh5NegroM)).toBe(1);
    await expect(page.locator("section", { has: page.getByRole("heading", { name: "Pagos" }) })).toContainText("Operación OP-778899");
    await expect(page.locator("section", { has: page.getByRole("heading", { name: "Pagos" }) })).toContainText("Acreditado en el banco");

    await page.getByRole("button", { name: "Pasar a preparación" }).click();
    await expect(badge(page)).toHaveText("En preparación");

    // Sin credenciales de Correo, despacho manual con número de seguimiento
    await page.getByLabel("Número de seguimiento").fill("TN000111222AR");
    await page.getByRole("button", { name: "Marcar como despachado" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Pedido despachado." })).toBeVisible();
    await expect(badge(page)).toHaveText("Despachado");

    // Link público para copiar y compartir
    const link = page.getByLabel("Link de seguimiento");
    await expect(link).toHaveValue(new RegExp(`/seguimiento/${token}$`));
    await expect(page.getByRole("button", { name: "Copiar link" })).toBeVisible();
    await expect(page.getByRole("link", { name: /WhatsApp/ })).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=/);

    await page.getByRole("button", { name: "Marcar como entregado" }).click();
    await expect(badge(page)).toHaveText("Entregado");

    // Historial con fecha, usuario y nota
    await expect(history(page)).toHaveCount(5);
    await expect(history(page).nth(0)).toContainText("Pendiente de pago");
    await expect(history(page).nth(0)).toContainText("Sistema");
    await expect(history(page).nth(1)).toContainText("Pagado");
    await expect(history(page).nth(1)).toContainText("admin");
    await expect(history(page).nth(3)).toContainText("Despachado");
    await expect(history(page).filter({ hasText: /\d{2}\/\d{2}\/\d{4}/ })).toHaveCount(5);

    // El seguimiento público muestra el número y responde aunque no haya API de Correo
    const res = await page.goto(`/seguimiento/${token}`);
    expect(res?.status()).toBe(200);
    await expect(page.locator(".tracking-number")).toHaveText("TN000111222AR");
    await expect(page.locator(".tracking-shipment")).toContainText("Sin seguimiento disponible por el momento.");
    await expect(page.locator(".step[aria-current=step]")).toContainText("Entregado");
  });

  test("el listado filtra por estado y busca por número, nombre, email, teléfono y seguimiento", async ({ page }) => {
    await placeOrder(page, { items: [{ variantId: IDS.guantesM, quantity: 1 }] });
    await placeOrder(page, {
      items: [{ variantId: IDS.guantesL, quantity: 1 }],
      delivery: "PICKUP",
      buyer: { name: "Otra Persona", email: "otra@example.com", phone: "11 4444-9999" },
    });
    await sql("UPDATE orders SET status = 'SHIPPED' WHERE number = 1");
    await sql("INSERT INTO shipments (id, order_id, tracking_number, created_at, updated_at) SELECT 'e2eship', id, 'TN999AR', now(), now() FROM orders WHERE number = 1");
    await login(page);
    await page.goto("/admin/pedidos");
    const rows = page.locator("tbody tr");
    await expect(rows).toHaveCount(2);

    await page.getByRole("navigation", { name: "Filtrar por estado" }).getByRole("link", { name: "Despachado" }).click();
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText("RDX-000001");

    for (const [q, expected] of [
      ["RDX-000002", "RDX-000002"],
      ["otra persona", "RDX-000002"],
      ["OTRA@example.com", "RDX-000002"],
      ["4444-9999", "RDX-000002"],
      ["1144449999", "RDX-000002"],
      ["TN999AR", "RDX-000001"],
    ] as const) {
      await page.goto("/admin/pedidos");
      await page.getByLabel("Buscar", { exact: true }).fill(q);
      await page.getByLabel("Buscar", { exact: true }).press("Enter");
      await expect(rows, q).toHaveCount(1);
      await expect(rows, q).toContainText(expected);
    }
  });

  test("cancelar un pedido pagado repone el stock y registra el motivo", async ({ page }) => {
    const { number } = await placeOrder(page, { items: [{ variantId: IDS.guantesM, quantity: 2 }], delivery: "PICKUP" });
    await login(page);
    await openOrder(page, number);
    await page.getByRole("button", { name: "Confirmar pago" }).click();
    await expect(badge(page)).toHaveText("Pagado");
    expect(await stockOf(IDS.guantesM)).toBe(3);

    page.once("dialog", (d) => d.accept());
    await page.locator("summary", { hasText: "Cancelar pedido" }).click();
    await page.getByLabel("Motivo").fill("El cliente se arrepintió");
    await page.getByRole("button", { name: "Cancelar pedido" }).click();
    await expect(badge(page)).toHaveText("Cancelado");
    expect(await stockOf(IDS.guantesM)).toBe(5);
    await expect(history(page).last()).toContainText("El cliente se arrepintió");
    await expect(page.getByRole("heading", { name: "Acciones" })).toHaveCount(0);
  });

  test("rechazar el diálogo de cancelación no cambia nada", async ({ page }) => {
    const { number } = await placeOrder(page);
    await login(page);
    await openOrder(page, number);
    page.once("dialog", (d) => d.dismiss());
    await page.locator("summary", { hasText: "Cancelar pedido" }).click();
    await page.getByRole("button", { name: "Cancelar pedido" }).click();
    await page.waitForTimeout(500);
    await expect(badge(page)).toHaveText("Pendiente de pago");
    const [order] = await sql<{ status: string }>("SELECT status FROM orders");
    expect(order!.status).toBe("PENDING_PAYMENT");
  });

  test("retiro con transferencia: pago, preparación y entrega en el local, sin despacho", async ({ page }) => {
    const { number, token } = await placeOrder(page, { items: [{ variantId: IDS.guantesM, quantity: 2 }], delivery: "PICKUP" });
    await login(page);
    await openOrder(page, number);
    await expect(page.locator("main")).toContainText("Retiro en el local");
    await expect(badge(page)).toHaveText("Pendiente de pago");

    await page.getByRole("button", { name: "Confirmar pago" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Pago confirmado. Se descontó el stock." })).toBeVisible();
    await expect(badge(page)).toHaveText("Pagado");
    expect(await stockOf(IDS.guantesM)).toBe(3);

    await page.getByRole("button", { name: "Pasar a preparación" }).click();
    await expect(badge(page)).toHaveText("En preparación");
    // Con retiro no hay despacho ni número de seguimiento
    await expect(page.getByRole("button", { name: "Marcar como despachado" })).toHaveCount(0);
    await expect(page.getByLabel("Número de seguimiento")).toHaveCount(0);

    await page.getByRole("button", { name: "Marcar como entregado" }).click();
    await expect(badge(page)).toHaveText("Entregado");
    await expect(history(page)).toHaveCount(4);

    await page.goto(`/seguimiento/${token}`);
    await expect(page.locator(".step[aria-current=step]")).toContainText("Retirado");
  });

  test("retiro con efectivo se cobra y entrega en un paso", async ({ page }) => {
    const { number } = await placeOrder(page, { items: [{ variantId: IDS.guantesM, quantity: 1 }], payment: "CASH" });
    await login(page);
    await openOrder(page, number);
    await expect(page.getByRole("button", { name: "Confirmar pago" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Pasar a preparación" })).toHaveCount(0);
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Cobrar y entregar" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Cobrado en efectivo y entregado." })).toBeVisible();
    await expect(badge(page)).toHaveText("Entregado");
    expect(await stockOf(IDS.guantesM)).toBe(4);
    await expect(page.locator("section", { has: page.getByRole("heading", { name: "Pagos" }) })).toContainText("$12.750,00");
  });

  test("sin stock suficiente, confirmar el pago se rechaza y nombra la variante", async ({ page }) => {
    const { number } = await placeOrder(page, { items: [{ variantId: IDS.rh5RojoL, quantity: 1 }] });
    await sql("UPDATE product_variants SET stock = 0 WHERE id = $1", [IDS.rh5RojoL]);
    await login(page);
    await openOrder(page, number);
    await page.getByRole("button", { name: "Confirmar pago" }).click();
    await expect(page.locator(".alert[role=alert]")).toContainText("Casco Halcón RH5");
    await expect(badge(page)).toHaveText("Pendiente de pago");
  });
});
