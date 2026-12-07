import type { Locator, Page } from "@playwright/test";
import { expect, IDS, placeOrder, setCart, sql, test, waitForQuote } from "./support/fixtures";

const PHONE = { width: 390, height: 844 };

/**
 * Elementos que se tocan y miden menos de 44×44 px. Los radios y checkboxes se miden por su etiqueta, que
 * es la zona que se toca. Se exceptúan los links dentro de un texto (párrafos), como permite WCAG.
 */
async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const selector = "a[href], button, input:not([type=hidden]), select, textarea, summary";
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(selector)) {
      const style = getComputedStyle(el);
      if (el.closest("[hidden], details:not([open]) > :not(summary)") || style.visibility === "hidden" || el.getClientRects().length === 0) continue;
      if (el.matches("a") && el.closest("p")) continue;
      const target = el.matches("input[type=radio], input[type=checkbox]") && el.closest("label") ? el.closest("label")! : el;
      const box = target.getBoundingClientRect();
      if (box.width === 0 && box.height === 0) continue;
      if (box.width < 44 - 0.5 || box.height < 44 - 0.5) {
        const name = (el.getAttribute("aria-label") || el.textContent || el.getAttribute("name") || el.tagName).trim().replace(/\s+/g, " ").slice(0, 40);
        out.push(`${el.tagName.toLowerCase()} "${name}" ${Math.round(box.width)}×${Math.round(box.height)}`);
      }
    }
    return out;
  });
}

test.describe("celular", () => {
  test.use({ viewport: PHONE, hasTouch: true });

  test("zonas táctiles de al menos 44×44 px en la tienda", async ({ page }) => {
    const { token } = await placeOrder(page, { items: [{ variantId: IDS.guantesM, quantity: 1 }] });
    await setCart(page, [{ variantId: IDS.rh5NegroM, quantity: 2 }]);
    const found: Record<string, string[]> = {};
    const check = async (path: string, ready?: () => Promise<void>) => {
      await page.goto(path);
      if (ready) await ready();
      const small = await smallTargets(page);
      if (small.length) found[path.replace(token, "<token>")] = small;
    };
    await check("/");
    await check("/productos/cascos");
    await check("/producto/casco-halcon-rh5");
    await check("/carrito", () => expect(page.locator(".summary-total")).toBeVisible());
    await check("/checkout", () => waitForQuote(page));
    await check(`/pedido/${token}`);
    await check(`/seguimiento/${token}`);
    await check("/seguimiento");
    await check("/arrepentimiento");
    await page.goto("/");
    await page.locator(".mobile-menu summary").click();
    const menu = await smallTargets(page);
    if (menu.length) found["menú de celular"] = menu;
    expect(found).toEqual({});
  });

  test("el botón de WhatsApp no tapa los botones de compra, de confirmación ni el total", async ({ page }) => {
    const covered: string[] = [];
    const float = page.locator(".whatsapp-float");
    const check = async (label: string, target: Locator) => {
      await expect(target).toBeVisible();
      // Peor caso: el elemento pegado al borde de abajo de la pantalla, donde está el botón flotante
      await target.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().bottom - window.innerHeight + 8));
      if (!(await float.isVisible())) return;
      const wa = (await float.boundingBox())!;
      const el = (await target.boundingBox())!;
      const overlap = !(wa.x + wa.width <= el.x || wa.x >= el.x + el.width || wa.y + wa.height <= el.y || wa.y >= el.y + el.height);
      if (overlap) covered.push(label);
    };
    // Donde no hay compra, el botón flotante está
    await page.goto("/");
    await expect(float).toBeVisible();

    await page.goto("/producto/casco-halcon-rh5");
    await check("Agregar al carrito", page.getByRole("button", { name: "Agregar al carrito" }));
    await setCart(page, [{ variantId: IDS.rh5NegroM, quantity: 1 }]);
    await page.goto("/carrito");
    await check("total del carrito", page.locator(".summary-total"));
    await check("Iniciar compra", page.getByRole("link", { name: "Iniciar compra" }));
    await page.goto("/checkout");
    await waitForQuote(page);
    await check("total del checkout", page.locator(".summary-total").first());
    await check("Confirmar pedido", page.getByRole("button", { name: "Confirmar pedido" }));
    // WhatsApp sigue a mano en la barra superior
    await expect(page.locator(".top-bar").getByRole("link", { name: "WhatsApp" })).toBeVisible();
    expect(covered).toEqual([]);
  });

  test("el carrusel usa la imagen vertical cuando está cargada", async ({ page }) => {
    const [productImage] = await sql<{ url: string }>("SELECT url FROM product_images WHERE id = 'e2eirh5b'");
    await sql("UPDATE hero_slides SET mobile_image_url = $1 WHERE id = 'e2eslide'", [productImage!.url]);
    const encoded = encodeURIComponent(productImage!.url);
    await page.goto("/");
    const img = page.locator(".hero-img").first();
    await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).currentSrc)).toContain(encoded);
    await page.setViewportSize({ width: 1366, height: 900 });
    await page.reload();
    await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).currentSrc)).not.toContain(encoded);
    await expect(img).toHaveAttribute("alt", "Temporada de cascos");
  });
});
