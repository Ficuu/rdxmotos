import { test as base, expect, type Page } from "@playwright/test";
import { ADMIN, IDS, resetData, sql } from "./data";

let ipCounter = 0;

/**
 * - Cada test arranca con los datos de referencia.
 * - Cada test usa otra IP (X-Forwarded-For) para que los límites de intentos de un test no afecten a otro.
 */
export const test = base.extend<{ resetDb: void; clientIp: string }>({
  resetDb: [
    async ({}, use) => {
      await resetData();
      await use();
    },
    { auto: true },
  ],
  clientIp: async ({}, use) => {
    ipCounter += 1;
    await use(`10.${process.pid % 250}.${Math.floor(ipCounter / 250)}.${ipCounter % 250}`);
  },
  extraHTTPHeaders: async ({ clientIp }, use) => {
    await use({ "x-forwarded-for": clientIp });
  },
});

export { expect, IDS, sql };

/** Carga el carrito directamente en localStorage (los precios siempre los calcula el servidor). */
export async function setCart(page: Page, items: { variantId: string; quantity: number }[]): Promise<void> {
  await page.goto("/");
  await page.evaluate((value) => localStorage.setItem("rdx-cart-v1", JSON.stringify(value)), items);
}

/**
 * Espera a que el formulario de login esté hidratado: React enfoca el campo Usuario (autoFocus) al hidratar,
 * y si eso pasa en medio de un fill, el texto termina en el campo equivocado.
 */
export async function loginFormReady(page: Page): Promise<void> {
  await expect(page.getByLabel("Usuario")).toBeFocused();
}

export async function login(page: Page, user = ADMIN): Promise<void> {
  await page.goto("/admin/login");
  await loginFormReady(page);
  await page.getByLabel("Usuario").fill(user.username);
  await page.getByLabel("Contraseña").fill(user.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.waitForURL((url) => url.pathname.startsWith("/admin") && !url.pathname.startsWith("/admin/login"));
}

export interface Buyer {
  name: string;
  email: string;
  phone: string;
}

export const BUYER: Buyer = { name: "Comprador de Prueba", email: "comprador@example.com", phone: "351 555-1234" };

export async function fillCustomer(page: Page, buyer: Buyer = BUYER): Promise<void> {
  await page.getByLabel("Nombre y apellido").fill(buyer.name);
  await page.getByLabel("Email").fill(buyer.email);
  await page.getByLabel("Teléfono").fill(buyer.phone);
}

export async function fillAddress(page: Page): Promise<void> {
  await page.getByLabel("Calle", { exact: true }).fill("Avenida Siempreviva");
  await page.getByLabel("Número", { exact: true }).fill("742");
  await page.getByLabel("Ciudad", { exact: true }).fill("Córdoba");
  await page.getByLabel("Provincia").selectOption("X");
  await page.getByLabel("Código postal").fill("5000");
}

/** Resumen del checkout o del carrito como texto de una línea. */
export async function summaryText(page: Page): Promise<string> {
  return (await page.locator(".summary").first().innerText()).replace(/\s+/g, " ");
}

/** Espera a que el resumen del checkout termine de recalcular. */
export async function waitForQuote(page: Page): Promise<void> {
  await expect(page.getByRole("button", { name: "Confirmar pedido" })).toBeEnabled();
}

/** Crea un pedido por la UI y devuelve la URL de la página del pedido y el número. */
export async function placeOrder(
  page: Page,
  options: { items?: { variantId: string; quantity: number }[]; delivery?: "HOME" | "PICKUP"; payment?: "TRANSFER" | "CASH"; buyer?: Buyer } = {},
): Promise<{ url: string; number: string; token: string }> {
  await setCart(page, options.items ?? [{ variantId: IDS.rh5NegroM, quantity: 1 }]);
  await page.goto("/checkout");
  await fillCustomer(page, options.buyer);
  if (options.payment === "CASH") await page.getByLabel(/Efectivo/).check();
  else if ((options.delivery ?? "HOME") === "PICKUP") await page.getByLabel(/Retiro en el local/).check();
  if ((options.delivery ?? "HOME") === "HOME" && options.payment !== "CASH") await fillAddress(page);
  await waitForQuote(page);
  await page.getByRole("button", { name: "Confirmar pedido" }).click();
  await page.waitForURL(/\/pedido\/[A-Za-z0-9_-]{43}$/);
  const number = (await page.locator(".order-number strong").innerText()).trim();
  const url = page.url();
  return { url, number, token: url.split("/").pop()! };
}
