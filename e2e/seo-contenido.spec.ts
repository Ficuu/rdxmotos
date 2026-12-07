import { expect, IDS, login, placeOrder, setCart, test, waitForQuote } from "./support/fixtures";

const PUBLIC_PAGES = [
  "/",
  "/productos",
  "/productos/cascos",
  "/productos/cascos/integrales",
  "/productos/indumentaria",
  "/producto/casco-halcon-rh5",
  "/producto/guantes-touring",
  "/seguimiento",
  "/contacto",
  "/arrepentimiento",
  "/paginas/politicas-de-envio",
];

test.describe("SEO", () => {
  test("cada página pública tiene título, descripción y URL canónica propios", async ({ page }) => {
    const seen = { titles: new Map<string, string>(), descriptions: new Map<string, string>() };
    const problems: string[] = [];
    for (const path of PUBLIC_PAGES) {
      await page.goto(path);
      const title = await page.title();
      const description = (await page.locator('meta[name="description"]').getAttribute("content")) ?? "";
      const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
      if (!title) problems.push(`${path}: sin título`);
      if ((title.match(/RDX Motos/g) ?? []).length > 1) problems.push(`${path}: el nombre de la tienda se repite en el título (${title})`);
      if (description.length < 30) problems.push(`${path}: descripción corta o vacía (${description})`);
      if (/^#|\s-\s/.test(description)) problems.push(`${path}: la descripción tiene marcas de Markdown (${description})`);
      if (seen.titles.has(title)) problems.push(`${path}: mismo título que ${seen.titles.get(title)}`);
      if (seen.descriptions.has(description)) problems.push(`${path}: misma descripción que ${seen.descriptions.get(description)}`);
      if (!canonical || new URL(canonical).pathname !== path) problems.push(`${path}: canónica ${canonical}`);
      seen.titles.set(title, path);
      seen.descriptions.set(description, path);
    }
    // Los filtros y el orden no generan páginas nuevas para los buscadores
    await page.goto("/productos?marca=ls2&orden=precio-asc");
    expect(new URL((await page.locator('link[rel="canonical"]').getAttribute("href"))!).pathname).toBe("/productos");
    expect(problems).toEqual([]);
  });

  test("la ficha tiene datos estructurados de producto con precio en ARS y disponibilidad", async ({ page }) => {
    const productData = async (path: string) => {
      await page.goto(path);
      const raw = await page.locator('script[type="application/ld+json"]').textContent();
      return JSON.parse(raw!) as {
        "@type": string;
        name: string;
        url: string;
        image: string[];
        brand?: { name: string };
        offers: { priceCurrency: string; price: string; availability: string };
      };
    };
    const rh5 = await productData("/producto/casco-halcon-rh5");
    expect(rh5["@type"]).toBe("Product");
    expect(rh5.name).toBe("Casco Halcón RH5");
    expect(rh5.brand?.name).toBe("LS2");
    expect(rh5.offers).toEqual({ "@type": "Offer", priceCurrency: "ARS", price: "89990.00", availability: "https://schema.org/InStock" });
    expect(new URL(rh5.url).pathname).toBe("/producto/casco-halcon-rh5");
    expect(rh5.image.length).toBe(2);
    for (const image of rh5.image) expect(image).toMatch(/^https?:\/\/[^/]+\/uploads\//);

    const soldOut = await productData("/producto/casco-agotado");
    expect(soldOut.offers.availability).toBe("https://schema.org/OutOfStock");
  });

  test("sitemap.xml lista la home, los listados, las categorías y productos activos y las páginas publicadas", async ({ request }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname);
    for (const path of [
      "/",
      "/productos",
      "/productos/cascos",
      "/productos/cascos/integrales",
      "/productos/cascos/rebatibles",
      "/productos/indumentaria",
      "/producto/casco-halcon-rh5",
      "/producto/casco-hro-h5",
      "/producto/guantes-touring",
      "/paginas/politicas-de-envio",
    ]) {
      expect(paths, path).toContain(path);
    }
    for (const path of ["/productos/oculta", "/producto/casco-inactivo", "/paginas/borrador", "/carrito", "/checkout"]) {
      expect(paths, path).not.toContain(path);
    }
  });
});

test.describe("contenido", () => {
  // Palabras que no corresponden: la tienda no acepta tarjetas, no tiene cuentas de cliente y habla en rioplatense.
  const FORBIDDEN = /tarjeta|cuotas?\b|crear (una )?cuenta|mi cuenta|iniciar sesión|registrarte|\b(puedes|tienes|quieres|debes|elige|ingresa|escribe|selecciona|introduce|contáctanos)\b/i;

  test("textos de la tienda sin tarjetas, cuotas ni cuentas de cliente, y en rioplatense", async ({ page }) => {
    const found: string[] = [];
    const check = async (label: string) => {
      const text = await page.locator("body").innerText();
      const match = FORBIDDEN.exec(text);
      if (match) found.push(`${label}: "${text.slice(Math.max(match.index - 40, 0), match.index + 40).replace(/\s+/g, " ")}"`);
    };
    for (const path of PUBLIC_PAGES) {
      await page.goto(path);
      await check(path);
    }
    await setCart(page, [{ variantId: IDS.guantesM, quantity: 1 }]);
    await page.goto("/carrito");
    await expect(page.locator(".summary-total")).toBeVisible();
    await check("/carrito");
    await page.goto("/checkout");
    await waitForQuote(page);
    await check("/checkout");
    const { token } = await placeOrder(page);
    await check("/pedido");
    await page.goto(`/seguimiento/${token}`);
    await check("/seguimiento/<token>");
    expect(found).toEqual([]);
  });

  test("la home no promete envíos ni medios de pago que no existen", async ({ page }) => {
    await page.goto("/");
    const benefits = page.getByRole("region", { name: "Beneficios" });
    await expect(benefits).toBeVisible();
    // El envío a sucursal todavía no se ofrece en el checkout
    await expect(benefits).not.toContainText(/sucursal/i);
    await expect(page.locator(".top-bar")).not.toContainText(/cuota|tarjeta/i);
    // El panel no sugiere anunciar cuotas en la barra superior y avisa que no se prometan
    await login(page);
    await page.goto("/admin/configuracion");
    const hint = page.locator(".field", { has: page.getByLabel("Texto de la barra superior") });
    await expect(hint).not.toContainText("cuotas sin interés");
    await expect(hint).toContainText("No anuncies medios de pago que la tienda no acepta");
  });
});
