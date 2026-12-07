import type { Locator, Page } from "@playwright/test";
import { expect, fillCustomer, IDS, login, setCart, sql, test, waitForQuote } from "./support/fixtures";

/** Avanza con Tab hasta que el elemento tenga el foco: prueba que se llega con el teclado. */
async function tabTo(page: Page, target: Locator, max = 80, key: "Tab" | "Shift+Tab" = "Tab"): Promise<void> {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
    await page.keyboard.press(key);
  }
  throw new Error(`No se llegó con Tab a ${target.toString()}`);
}

/** El foco se ve: borde (outline) o sombra en el elemento, o en su etiqueta si es un radio. */
async function hasFocusRing(target: Locator): Promise<boolean> {
  return target.evaluate((el) => {
    const visible = (node: Element) => {
      const s = getComputedStyle(node);
      return (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none";
    };
    return visible(el) || (el.closest("label") ? visible(el.closest("label")!) : false);
  });
}

async function addSecondSlide(withMobile = false): Promise<{ mobileUrl: string | null }> {
  const [first] = await sql<{ image_url: string }>("SELECT image_url FROM hero_slides WHERE id = 'e2eslide'");
  const [productImage] = await sql<{ url: string }>("SELECT url FROM product_images WHERE id = 'e2eirh5b'");
  const mobileUrl = withMobile ? productImage!.url : null;
  await sql(
    `INSERT INTO hero_slides (id, image_url, mobile_image_url, alt, link_url, sort_order, active, updated_at)
     VALUES ('e2eslide2', $1, NULL, 'Indumentaria de invierno', '/productos/indumentaria', 1, true, now())`,
    [first!.image_url],
  );
  if (mobileUrl) await sql("UPDATE hero_slides SET mobile_image_url = $1 WHERE id = 'e2eslide'", [mobileUrl]);
  return { mobileUrl };
}

const currentSlide = (page: Page) => page.locator(".hero-slide:not([hidden])");

test.describe("teclado", () => {
  test("menú Productos: se abre con Tab y se recorre", async ({ page }) => {
    await page.goto("/");
    const trigger = page.getByRole("navigation", { name: "Menú principal", exact: true }).getByRole("link", { name: "Productos" });
    await tabTo(page, trigger);
    expect(await hasFocusRing(trigger)).toBe(true);
    const panel = page.locator(".nav-dropdown-panel");
    await expect(panel).toBeVisible();
    await page.keyboard.press("Tab");
    const all = panel.getByRole("link", { name: "Ver todos" });
    await expect(all).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(panel.getByRole("link", { name: "Cascos" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/productos\/cascos$/);
  });

  test("menú de celular: se abre con Enter y sus links se usan con Tab", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const toggle = page.locator(".mobile-menu summary");
    await tabTo(page, toggle);
    expect(await hasFocusRing(toggle)).toBe(true);
    await page.keyboard.press("Enter");
    const nav = page.getByRole("navigation", { name: "Menú principal (celular)" });
    await expect(nav).toBeVisible();
    await tabTo(page, nav.getByRole("link", { name: "Indumentaria" }), 10);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/productos\/indumentaria$/);
    await expect(nav).toBeHidden();
  });

  test("carrusel: flechas y puntos con el teclado", async ({ page }) => {
    await addSecondSlide();
    await page.goto("/");
    await expect(currentSlide(page)).toHaveAttribute("aria-label", "1 de 2");
    const next = page.getByRole("button", { name: "Siguiente" });
    await tabTo(page, next);
    expect(await hasFocusRing(next)).toBe(true);
    await page.keyboard.press("Enter");
    await expect(currentSlide(page)).toHaveAttribute("aria-label", "2 de 2");
    await expect(currentSlide(page).getByRole("img")).toHaveAttribute("alt", "Indumentaria de invierno");
    const firstDot = page.getByRole("button", { name: "Ir a la diapositiva 1" });
    await tabTo(page, firstDot, 10);
    await page.keyboard.press("Space");
    await expect(currentSlide(page)).toHaveAttribute("aria-label", "1 de 2");
    await expect(firstDot).toHaveAttribute("aria-current", "true");
  });

  test("ficha y carrito: color, talle y cantidades con el teclado", async ({ page }) => {
    await page.goto("/producto/casco-halcon-rh5");
    const black = page.getByRole("button", { name: "Negro", exact: true });
    await tabTo(page, black);
    expect(await hasFocusRing(black)).toBe(true);
    await page.keyboard.press("Enter");
    await expect(black).toHaveAttribute("aria-pressed", "true");
    // El talle L de negro no tiene stock: queda M, que se elige solo o con el teclado
    const medium = page.getByRole("button", { name: "M", exact: true });
    if ((await medium.getAttribute("aria-pressed")) !== "true") {
      await tabTo(page, medium, 10);
      await page.keyboard.press("Enter");
    }
    await expect(medium).toHaveAttribute("aria-pressed", "true");
    const qty = page.getByRole("group", { name: "Cantidad" });
    await tabTo(page, qty.getByRole("button", { name: "Sumar uno" }), 10);
    await page.keyboard.press("Enter");
    await expect(qty.locator("output")).toHaveText("2");
    await tabTo(page, page.getByRole("button", { name: "Agregar al carrito" }), 10);
    await page.keyboard.press("Enter");
    // El aviso está en una región que leen los lectores de pantalla
    await expect(page.locator("[aria-live=polite]").filter({ hasText: /Agregaste/ })).toBeVisible();

    await page.goto("/carrito");
    await expect(page.locator(".summary-total")).toBeVisible();
    const lineQty = page.getByRole("group", { name: "Cantidad de Casco Halcón RH5" });
    const minus = lineQty.getByRole("button", { name: "Restar uno" });
    await tabTo(page, minus);
    expect(await hasFocusRing(minus)).toBe(true);
    await page.keyboard.press("Enter");
    await expect(lineQty.locator("output")).toHaveText("1");
    await expect(lineQty.locator("output")).toHaveAttribute("aria-live", "polite");
    // "Quitar" está antes que la cantidad: se llega volviendo con Shift+Tab
    await tabTo(page, page.getByRole("button", { name: /Quitar/ }), 10, "Shift+Tab");
    await page.keyboard.press("Enter");
    await expect(page.getByText(/carrito está vacío/i)).toBeVisible();
  });

  test("checkout y pedido: entrega, pago, confirmar y copiar con el teclado", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText: async (text: string) => void ((window as unknown as { __copied: string }).__copied = text) },
      });
    });
    await setCart(page, [{ variantId: IDS.guantesM, quantity: 1 }]);
    await page.goto("/checkout");
    await waitForQuote(page);
    await fillCustomer(page);

    const home = page.getByRole("radio", { name: /Envío a domicilio/ });
    const pickup = page.getByRole("radio", { name: /Retiro en el local/ });
    await tabTo(page, home);
    expect(await hasFocusRing(home)).toBe(true);
    await page.keyboard.press("ArrowDown");
    await expect(pickup).toBeChecked();
    await expect(pickup).toBeFocused();

    const transfer = page.getByRole("radio", { name: /Transferencia/ });
    const cash = page.getByRole("radio", { name: /Efectivo/ });
    await tabTo(page, transfer, 20);
    await page.keyboard.press("ArrowDown");
    await expect(cash).toBeChecked();
    await page.keyboard.press("ArrowUp");
    await expect(transfer).toBeChecked();
    await waitForQuote(page);

    await tabTo(page, page.getByRole("button", { name: "Confirmar pedido" }), 40);
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/pedido\//);

    const copyAlias = page.getByRole("button", { name: "Copiar alias" });
    await tabTo(page, copyAlias);
    expect(await hasFocusRing(copyAlias)).toBe(true);
    await page.keyboard.press("Enter");
    // El texto del botón cambia (y se anuncia): el foco sigue en el mismo botón
    await expect(page.getByRole("button", { name: "¡Copiado!" })).toBeFocused();
    expect(await page.evaluate(() => (window as unknown as { __copied?: string }).__copied)).toBe("PRUEBA.ALIAS.E2E");
  });
});

test.describe("estructura y lectores de pantalla", () => {
  test("un solo h1, títulos en orden y lang es-AR en la tienda y el panel", async ({ page }) => {
    await setCart(page, [{ variantId: IDS.guantesM, quantity: 1 }]);
    const problems: string[] = [];
    const check = async (path: string) => {
      await page.goto(path);
      const result = await page.evaluate(() => {
        const headings = [...document.querySelectorAll("h1, h2, h3, h4, h5, h6")].filter((h) => !h.closest("[hidden]"));
        const levels = headings.map((h) => Number(h.tagName[1]));
        const skips = levels.flatMap((level, i) => (i > 0 && level > levels[i - 1]! + 1 ? [`h${levels[i - 1]} → h${level} (${headings[i]!.textContent?.trim()})`] : []));
        return { lang: document.documentElement.lang, h1: levels.filter((l) => l === 1).length, first: levels[0], skips };
      });
      if (result.lang !== "es-AR") problems.push(`${path}: lang=${result.lang}`);
      if (result.h1 !== 1) problems.push(`${path}: ${result.h1} h1`);
      if (result.first !== 1) problems.push(`${path}: empieza con h${result.first}`);
      for (const skip of result.skips) problems.push(`${path}: ${skip}`);
    };
    for (const path of [
      "/",
      "/productos",
      "/productos/cascos",
      "/producto/casco-halcon-rh5",
      "/buscar?q=casco",
      "/carrito",
      "/checkout",
      "/seguimiento",
      "/contacto",
      "/arrepentimiento",
      "/paginas/politicas-de-envio",
      "/no-existe",
    ]) {
      await check(path);
    }
    await login(page);
    for (const path of ["/admin", "/admin/pedidos", "/admin/productos", "/admin/productos/e2erh5", "/admin/tags", "/admin/configuracion", "/admin/arrepentimientos"]) {
      await check(path);
    }
    expect(problems).toEqual([]);
  });

  test("imágenes con texto alternativo y los íconos ocultos para lectores de pantalla", async ({ page }) => {
    const problems: string[] = [];
    for (const path of ["/", "/productos", "/producto/casco-halcon-rh5", "/contacto"]) {
      await page.goto(path);
      const result = await page.evaluate(() => ({
        withoutAlt: [...document.querySelectorAll("img:not([alt])")].map((i) => (i as HTMLImageElement).src),
        // Fotos de productos y del carrusel: siempre con descripción
        emptyContent: [...document.querySelectorAll(".product-card img:not(.product-card-img-hover), .gallery img, .product-gallery img, .hero-img")]
          .filter((i) => !(i as HTMLImageElement).alt.trim())
          .map((i) => (i as HTMLImageElement).src),
        // Íconos: decorativos (aria-hidden) o con nombre propio
        loudSvgs: [...document.querySelectorAll("svg")].filter((s) => s.getAttribute("aria-hidden") !== "true" && !s.getAttribute("aria-label") && !s.querySelector("title")).length,
      }));
      for (const src of result.withoutAlt) problems.push(`${path}: sin alt ${src}`);
      for (const src of result.emptyContent) problems.push(`${path}: alt vacío en ${src}`);
      if (result.loudSvgs) problems.push(`${path}: ${result.loudSvgs} íconos sin aria-hidden`);
    }
    expect(problems).toEqual([]);
  });

  test("avisos de formularios y del carrito en regiones que se anuncian", async ({ page }) => {
    await page.goto("/");
    await page.locator("#newsletter-email").fill("lector@example.com");
    await page.getByRole("button", { name: "Suscribirme" }).click();
    await expect(page.locator(".newsletter").getByRole("status")).toBeVisible();

    await page.goto("/seguimiento");
    await page.getByLabel("Número de pedido").fill("RDX-999999");
    await page.getByLabel("Email con el que compraste").fill("nadie@example.com");
    await page.getByRole("button", { name: "Ver estado" }).click();
    await expect(page.locator("#contenido").getByRole("alert")).toBeVisible();

    // Un producto que ya no se vende: el carrito lo saca y lo avisa en una región de estado
    await setCart(page, [{ variantId: IDS.inactivoM, quantity: 1 }, { variantId: IDS.guantesM, quantity: 1 }]);
    await page.goto("/carrito");
    await expect(page.getByRole("status").filter({ hasText: /ya no está disponible/ })).toBeVisible();
  });
});

test.describe("carrusel automático", () => {
  test("avanza solo, se pausa con el mouse y el foco", async ({ page }) => {
    await addSecondSlide();
    await page.clock.install();
    await page.goto("/");
    await expect(currentSlide(page)).toHaveAttribute("aria-label", "1 de 2");
    await page.clock.runFor(6500);
    await expect(currentSlide(page)).toHaveAttribute("aria-label", "2 de 2");

    await page.locator(".hero").hover();
    await page.clock.runFor(20_000);
    await expect(currentSlide(page)).toHaveAttribute("aria-label", "2 de 2");
    await page.mouse.move(5, 890);
    await page.clock.runFor(6500);
    await expect(currentSlide(page)).toHaveAttribute("aria-label", "1 de 2");

    await page.getByRole("button", { name: "Ir a la diapositiva 2" }).focus();
    await page.clock.runFor(20_000);
    await expect(currentSlide(page)).toHaveAttribute("aria-label", "1 de 2");
  });

  test("con 'reducir movimiento' no avanza solo", async ({ page }) => {
    await addSecondSlide();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.clock.install();
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Siguiente" })).toBeVisible();
    await page.clock.runFor(30_000);
    await expect(currentSlide(page)).toHaveAttribute("aria-label", "1 de 2");
  });
});

test.describe("contraste", () => {
  test("el panel avisa cuando los colores de un tag tienen poco contraste", async ({ page }) => {
    await login(page);
    await page.goto("/admin/tags/e2etag2x1");
    const warning = page.getByRole("status").filter({ hasText: "Contraste bajo" });
    await expect(warning).toHaveCount(0);
    await page.getByLabel("Color del texto").fill("#ee8888");
    await expect(warning).toBeVisible();
    await expect(warning).toContainText(/\d,\d:1/);
    await page.getByLabel("Color del texto").fill("#ffffff");
    await expect(warning).toHaveCount(0);
    // Texto destacado: el color se lee sobre el fondo blanco de la página
    await page.getByLabel("Tipo").selectOption("PROMO");
    await page.locator("#bgColor").fill("#ffcc00");
    await expect(warning).toBeVisible();
  });
});
