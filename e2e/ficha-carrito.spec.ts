import { expect, IDS, setCart, summaryText, test } from "./support/fixtures";

test.describe("ficha: color, talle y carrito", () => {
  test("combinaciones sin stock deshabilitadas y talle obligatorio", async ({ page }) => {
    await page.goto("/producto/casco-halcon-rh5");
    await page.getByRole("button", { name: "Negro" }).click();
    await expect(page.getByRole("button", { name: "L", exact: true })).toBeDisabled(); // Negro L sin stock
    await expect(page.getByRole("button", { name: "M", exact: true })).toBeEnabled();
    await page.getByRole("button", { name: "Rojo" }).click();
    await expect(page.getByRole("button", { name: "M", exact: true })).toBeDisabled(); // no existe Rojo M
    // Con más de un talle con stock no se elige ninguno solo.
    await page.goto("/producto/guantes-touring");
    await page.getByRole("button", { name: "Agregar al carrito" }).click();
    await expect(page.getByText("Elegí un talle.")).toBeVisible();
    await expect(page.locator(".header-cart")).toHaveAttribute("aria-label", "Carrito vacío");
  });

  test("no deja superar el stock y el contador se actualiza", async ({ page }) => {
    await page.goto("/producto/casco-halcon-rh5");
    await page.getByRole("button", { name: "Rojo" }).click();
    await page.getByRole("button", { name: "L", exact: true }).click();
    await expect(page.getByRole("button", { name: "Sumar uno" })).toBeDisabled(); // stock 1
    await page.getByRole("button", { name: "Agregar al carrito" }).click();
    await expect(page.locator(".header-cart")).toHaveAttribute("aria-label", "Carrito: 1 producto");
    await page.getByRole("button", { name: "Agregar al carrito" }).click();
    await expect(page.getByText("Ya tenés en el carrito todo el stock disponible.")).toBeVisible();
    await expect(page.locator(".header-cart")).toHaveAttribute("aria-label", "Carrito: 1 producto");
  });

  test("la variante con precio propio muestra ese precio", async ({ page }) => {
    await page.goto("/producto/guantes-touring");
    await page.getByRole("button", { name: "L", exact: true }).click();
    await expect(page.locator(".product-info .price-current")).toHaveText("$16.000,00");
    await page.getByRole("button", { name: "M", exact: true }).click();
    await expect(page.locator(".product-info .price-current")).toHaveText("$15.000,00");
  });

  test("dos combinaciones son dos líneas y el 2x1 cobra una", async ({ page }) => {
    await page.goto("/producto/casco-halcon-rh5");
    await page.getByRole("button", { name: "Negro" }).click();
    await page.getByRole("button", { name: "M", exact: true }).click();
    await page.getByRole("button", { name: "Agregar al carrito" }).click();
    await page.getByRole("button", { name: "Rojo" }).click();
    await page.getByRole("button", { name: "L", exact: true }).click();
    await page.getByRole("button", { name: "Agregar al carrito" }).click();
    await page.getByRole("link", { name: "Ver carrito" }).click();
    await expect(page.locator(".cart-line")).toHaveCount(2);
    await expect(page.locator(".summary-total")).toContainText("$89.990,00");
    const summary = await summaryText(page);
    expect(summary).toContain("Subtotal $179.980,00");
    expect(summary).toContain("2x1 en cascos −$89.990,00");
    await expect(page.locator(".cart-line-promo")).toHaveText("Promo: 1 unidad gratis");
  });
});

test.describe("carrito", () => {
  test("cantidades mayores al stock y variantes inexistentes se corrigen en el servidor", async ({ page }) => {
    await setCart(page, [
      { variantId: IDS.rh5RojoL, quantity: 7 },
      { variantId: "noexiste123", quantity: 1 },
      { variantId: IDS.inactivoM, quantity: 1 },
    ]);
    await page.goto("/carrito");
    const notice = page.getByRole("status").filter({ hasText: "ajustamos la cantidad" });
    await expect(notice).toContainText("Solo quedan 1 de Casco Halcón RH5");
    await expect(page.getByRole("status").filter({ hasText: "Un producto ya no está disponible" })).toHaveCount(1);
    await expect(page.locator(".cart-line")).toHaveCount(1);
    await expect(page.locator(".summary-total")).toContainText("$89.990,00");
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("rdx-cart-v1") ?? "[]"));
    expect(stored).toEqual([{ variantId: IDS.rh5RojoL, quantity: 1 }]);
  });

  test("un precio inventado en localStorage no se usa", async ({ page }) => {
    await page.goto("/");
    await page.evaluate((id) => localStorage.setItem("rdx-cart-v1", JSON.stringify([{ variantId: id, quantity: 1, price: 1, unitPrice: 1 }])), IDS.guantesM);
    await page.goto("/carrito");
    await expect(page.locator(".summary-total")).toContainText("$15.000,00");
  });

  test("tres unidades en 2x1 cobran dos", async ({ page }) => {
    await setCart(page, [{ variantId: IDS.rh5NegroM, quantity: 3 }]);
    await page.goto("/carrito");
    await expect(page.locator(".summary-total")).toContainText("$179.980,00");
  });

  test("el carrito no muestra descuentos por medio de pago", async ({ page }) => {
    await setCart(page, [{ variantId: IDS.guantesM, quantity: 1 }]);
    await page.goto("/carrito");
    await expect(page.locator(".summary-total")).toBeVisible();
    await expect(page.locator("main")).not.toContainText(/transferencia|efectivo|OFF/i);
    await expect(page.locator(".summary")).toContainText("Se calcula en el checkout");
  });

  test("quitar y cambiar cantidades actualiza el total", async ({ page }) => {
    await setCart(page, [{ variantId: IDS.guantesM, quantity: 1 }, { variantId: IDS.h5BlancoM, quantity: 1 }]);
    await page.goto("/carrito");
    await expect(page.locator(".summary-total")).toContainText("$110.000,00");
    await page.getByRole("group", { name: "Cantidad de Guantes Touring" }).getByRole("button", { name: "Sumar uno" }).click();
    await expect(page.locator(".summary-total")).toContainText("$125.000,00");
    await page.getByRole("button", { name: "Quitar Casco Hro H5" }).click();
    await expect(page.locator(".summary-total")).toContainText("$30.000,00");
    await expect(page.locator(".header-cart")).toHaveAttribute("aria-label", "Carrito: 2 productos");
  });
});
