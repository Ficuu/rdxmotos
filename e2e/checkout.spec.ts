import { expect, fillAddress, fillCustomer, IDS, placeOrder, setCart, sql, summaryText, test, waitForQuote } from "./support/fixtures";

const PII = /Comprador de Prueba|comprador@example\.com|555-1234|Siempreviva|Avenida/;

test.describe("checkout", () => {
  test("domicilio + transferencia, de la ficha a la página del pedido", async ({ page }) => {
    await page.goto("/producto/casco-halcon-rh5");
    await page.getByRole("button", { name: "Negro" }).click();
    await page.getByRole("button", { name: "M", exact: true }).click();
    await page.getByRole("button", { name: "Agregar al carrito" }).click();
    await page.getByRole("button", { name: "Rojo" }).click();
    await page.getByRole("button", { name: "L", exact: true }).click();
    await page.getByRole("button", { name: "Agregar al carrito" }).click();
    await page.getByRole("link", { name: "Ver carrito" }).click();
    await page.getByRole("link", { name: "Iniciar compra" }).click();

    await expect(page.getByLabel("DNI (opcional)")).toBeVisible();
    await fillCustomer(page);
    await fillAddress(page);
    await waitForQuote(page);
    // 89.990 < 150.000 → envío $9.000; 10 % sobre el subtotal con promociones.
    expect(await summaryText(page)).toBe(
      "Subtotal $179.980,00 2x1 en cascos −$89.990,00 Descuento por transferencia (10%) −$8.999,00 Envío $9.000,00 Total $89.991,00",
    );
    await page.getByRole("button", { name: "Confirmar pedido" }).click();
    await page.waitForURL(/\/pedido\/[A-Za-z0-9_-]{43}$/);

    await expect(page.locator(".order-number")).toContainText("RDX-000001 · Pendiente de pago");
    await expect(page.locator(".header-cart")).toHaveAttribute("aria-label", "Carrito vacío");
    const pay = page.locator(".order-pay");
    await expect(pay).toContainText("$89.991,00");
    await expect(pay).toContainText("PRUEBA.ALIAS.E2E");
    await expect(pay).toContainText("0000000000000000000001");
    await expect(pay).toContainText("Titular de Prueba");
    await expect(pay).toContainText("número de pedido");
    const wa = pay.getByRole("link", { name: /WhatsApp/ });
    const href = decodeURIComponent((await wa.getAttribute("href")) ?? "");
    expect(href).toMatch(/^https:\/\/wa\.me\/5493510000000\?text=.*RDX-000001/);

    // Base: pedido pendiente, stock intacto, vencimiento a 48 h
    const [order] = await sql<{ status: string; public_token: string; hours: number }>(
      "SELECT status, public_token, EXTRACT(EPOCH FROM (expires_at - created_at)) / 3600 AS hours FROM orders",
    );
    expect(order!.status).toBe("PENDING_PAYMENT");
    expect(order!.public_token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Number(order!.hours)).toBeCloseTo(48, 3);
    const [{ stock }] = (await sql<{ stock: number }>("SELECT stock FROM product_variants WHERE id = $1", [IDS.rh5RojoL])) as [{ stock: number }];
    expect(stock).toBe(1);
  });

  test("el efectivo fija el retiro en el local y aplica su descuento", async ({ page }) => {
    await setCart(page, [{ variantId: IDS.guantesM, quantity: 2 }]);
    await page.goto("/checkout");
    await fillCustomer(page);
    await page.getByLabel(/Efectivo/).check();
    await expect(page.getByLabel(/Retiro en el local/)).toBeChecked();
    await expect(page.getByLabel(/Envío a domicilio/)).toBeDisabled();
    await waitForQuote(page);
    expect(await summaryText(page)).toBe("Subtotal $30.000,00 Descuento por efectivo (15%) −$4.500,00 Envío Gratis Total $25.500,00");
    await page.getByRole("button", { name: "Confirmar pedido" }).click();
    await page.waitForURL(/\/pedido\//);
    // Número, total y datos de retiro; sin datos bancarios
    await expect(page.locator(".order-number")).toContainText("RDX-000001");
    await expect(page.locator("main")).toContainText("Pagás en efectivo al retirar");
    await expect(page.locator("main")).toContainText("$25.500,00");
    await expect(page.locator("main")).toContainText("Calle de Prueba 100");
    await expect(page.locator("main")).toContainText("Lunes a viernes de 9 a 18");
    await expect(page.locator("main")).toContainText("Traé el número de pedido.");
    await expect(page.locator(".bank-data")).toHaveCount(0);
  });

  test("retiro con transferencia muestra datos bancarios y de retiro", async ({ page }) => {
    await placeOrder(page, { items: [{ variantId: IDS.guantesM, quantity: 1 }], delivery: "PICKUP" });
    await expect(page.locator(".bank-data")).toContainText("PRUEBA.ALIAS.E2E");
    await expect(page.locator("main")).toContainText("Calle de Prueba 100");
    await expect(page.locator("main")).toContainText("Lunes a viernes de 9 a 18");
    await expect(page.locator(".order-amount").first()).toHaveText("$13.500,00");
  });

  test("cambiar el medio de pago recalcula el resumen", async ({ page }) => {
    await setCart(page, [{ variantId: IDS.guantesM, quantity: 1 }]);
    await page.goto("/checkout");
    await page.getByLabel(/Retiro en el local/).check();
    await waitForQuote(page);
    await expect.poll(() => summaryText(page)).toContain("Descuento por transferencia (10%) −$1.500,00");
    await page.getByLabel(/Efectivo/).check();
    await expect.poll(() => summaryText(page)).toContain("Descuento por efectivo (15%) −$2.250,00");
    await expect(page.locator(".summary-total")).toContainText("$12.750,00");
  });

  test("con el subtotal en el umbral, el envío a domicilio es gratis", async ({ page }) => {
    await sql("UPDATE store_settings SET free_shipping_threshold = 32000");
    await setCart(page, [{ variantId: IDS.guantesL, quantity: 2 }]); // 2 × 16.000 = 32.000
    await page.goto("/checkout");
    await waitForQuote(page);
    await expect.poll(() => summaryText(page)).toContain("Envío Gratis");
    await setCart(page, [{ variantId: IDS.guantesM, quantity: 2 }]); // 30.000
    await page.goto("/checkout");
    await waitForQuote(page);
    await expect.poll(() => summaryText(page)).toContain("Envío $9.000,00");
  });

  test("errores junto a cada campo, en español, y se borran al corregir", async ({ page }) => {
    await setCart(page, [{ variantId: IDS.guantesM, quantity: 1 }]);
    await page.goto("/checkout");
    await waitForQuote(page);
    await page.getByLabel("Nombre y apellido").fill("Al");
    await page.getByLabel("Email").fill("no-es-un-email");
    await page.getByLabel("Código postal").fill("12");
    await page.getByRole("button", { name: "Confirmar pedido" }).click();
    await expect(page.locator(".alert[role=alert]").filter({ hasText: "Revisá los datos marcados." })).toBeVisible();
    const name = page.getByLabel("Nombre y apellido");
    await expect(name).toHaveAttribute("aria-invalid", "true");
    await expect(name).toBeFocused();
    await expect(page.locator("#customer\\.name-error")).toHaveText("Tiene que tener al menos 3 caracteres");
    await expect(page.locator("#customer\\.email-error")).toHaveText("Email inválido");
    await expect(page.locator("#customer\\.phone-error")).toBeVisible();
    await expect(page.locator("#delivery\\.postalCode-error")).toHaveText("Código postal inválido");
    await expect(page.locator("#delivery\\.provinceCode-error")).toHaveText("Elegí una provincia");
    for (const text of await page.locator(".field-error").allInnerTexts()) expect(text).not.toMatch(/expected|invalid|too/i);
    await name.fill("Ana Pérez");
    await expect(page.locator("#customer\\.name-error")).toHaveCount(0);
    await expect(name).not.toHaveAttribute("aria-invalid", "true");
    expect(Number((await sql<{ n: string }>("SELECT count(*) AS n FROM orders"))[0]!.n)).toBe(0);
  });

  test("si el stock baja antes de confirmar, se rechaza y se nombra la variante", async ({ page }) => {
    await setCart(page, [{ variantId: IDS.rh5NegroM, quantity: 2 }]);
    await page.goto("/checkout");
    await fillCustomer(page);
    await page.getByLabel(/Retiro en el local/).check();
    await waitForQuote(page);
    await sql("UPDATE product_variants SET stock = 1 WHERE id = $1", [IDS.rh5NegroM]);
    await page.getByRole("button", { name: "Confirmar pedido" }).click();
    const alert = page.locator(".alert[role=alert]").filter({ hasText: "No hay stock suficiente" });
    await expect(alert).toContainText("Casco Halcón RH5");
    await expect(alert).toContainText("disponibles: 1");
    expect(Number((await sql<{ n: string }>("SELECT count(*) AS n FROM orders"))[0]!.n)).toBe(0);
  });

  test("no hay campos de tarjeta ni scripts de pasarelas", async ({ page, baseURL }) => {
    const external: string[] = [];
    const origin = new URL(baseURL!).origin;
    page.on("request", (r) => {
      if (new URL(r.url()).origin !== origin) external.push(r.url());
    });
    await setCart(page, [{ variantId: IDS.guantesM, quantity: 1 }]);
    await page.goto("/checkout");
    await waitForQuote(page);
    await expect(page.locator('input[autocomplete^="cc-"], input[name*="card" i]')).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText(/tarjeta|cuotas/i);
    expect(external).toEqual([]);
  });

  test("el envío a sucursal no se ofrece sin el listado de Correo", async ({ page }) => {
    await setCart(page, [{ variantId: IDS.guantesM, quantity: 1 }]);
    await page.goto("/checkout");
    await waitForQuote(page);
    await expect(page.getByLabel(/Envío a sucursal/)).toHaveCount(0);
  });

  test("sin dirección de retiro no se ofrece retiro ni efectivo", async ({ page }) => {
    await sql("UPDATE store_settings SET pickup_address = NULL");
    await setCart(page, [{ variantId: IDS.guantesM, quantity: 1 }]);
    await page.goto("/checkout");
    await waitForQuote(page);
    await expect(page.getByLabel(/Retiro en el local/)).toHaveCount(0);
    await expect(page.getByLabel(/Efectivo/)).toHaveCount(0);
  });

  test("un descuento deshabilitado no aparece", async ({ page }) => {
    await sql("UPDATE store_settings SET transfer_discount_enabled = false");
    await setCart(page, [{ variantId: IDS.guantesM, quantity: 1 }]);
    await page.goto("/checkout");
    await waitForQuote(page);
    await expect(page.locator("main")).not.toContainText(/Descuento por transferencia|10% OFF/);
  });

  test("la página del pedido no muestra datos personales", async ({ page }) => {
    await placeOrder(page);
    await expect(page.locator("main")).not.toContainText(PII);
  });
});
