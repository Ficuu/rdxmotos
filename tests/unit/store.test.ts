import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown, markdownToText, parseBlocks, safeHref } from "@/lib/markdown";
import { toPublicSettings, whatsappLink } from "@/lib/store/settings";
import { isTagVisible, visibleTags, type TagWithPromotion } from "@/lib/store/tags";
import { colorHasStock, findVariant, imagesForColor, initialColor, initialSize, sizeHasStock, type VariantOption } from "@/lib/store/variants";
import type { StoreSettingsRow } from "@/lib/pricing/load";

const html = (source: string) => renderToStaticMarkup(Markdown({ source })).replace(/^<div>|<\/div>$/g, "");

describe("markdown", () => {
  it("arma títulos, listas y párrafos", () => {
    expect(parseBlocks("# Envíos\n\nTexto\nsegunda línea\n\n- uno\n- dos\n1. a")).toEqual([
      { kind: "heading", level: 2, text: "Envíos" },
      { kind: "paragraph", lines: ["Texto", "segunda línea"] },
      { kind: "list", ordered: false, items: ["uno", "dos"] },
      { kind: "list", ordered: true, items: ["a"] },
    ]);
  });

  it("el título más alto del texto pasa a h2 y el resto queda relativo, sin saltear niveles", () => {
    const levels = (source: string) => parseBlocks(source).flatMap((b) => (b.kind === "heading" ? [b.level] : []));
    expect(levels("## Quiénes somos\n\n### Detalle\n\n## Pagos")).toEqual([2, 3, 2]);
    expect(levels("### Solo h3")).toEqual([2]);
    expect(levels("# Uno\n## Dos\n### Tres")).toEqual([2, 3, 4]);
    expect(levels("Sin títulos")).toEqual([]);
  });

  it("no deja pasar HTML crudo", () => {
    const out = html('<script>alert(1)</script> <img src=x onerror="alert(1)">');
    expect(out).not.toContain("<script");
    expect(out).not.toContain("<img");
    expect(out).toContain("&lt;script&gt;");
  });

  it("solo acepta links seguros", () => {
    expect(safeHref("/paginas/envios")).toBe("/paginas/envios");
    expect(safeHref("https://example.com")).toBe("https://example.com");
    expect(safeHref("mailto:hola@example.com")).toBe("mailto:hola@example.com");
    expect(safeHref("javascript:alert(1)")).toBeNull();
    expect(safeHref("JaVaScRiPt:alert(1)")).toBeNull();
    expect(safeHref("data:text/html,hola")).toBeNull();
    expect(safeHref("//evil.example.com")).toBeNull();
    expect(html("[click](javascript:void0)")).toBe("<p>click</p>");
  });

  it("los links externos abren en otra pestaña sin pasar referencia", () => {
    expect(html("[sitio](https://example.com)")).toBe('<p><a href="https://example.com" target="_blank" rel="noopener noreferrer nofollow">sitio</a></p>');
    expect(html("**negrita** y *cursiva*")).toBe("<p><strong>negrita</strong> y <em>cursiva</em></p>");
  });

  it("texto plano recortado para la meta description", () => {
    expect(markdownToText("## Casco **integral** con [visor](https://x.com)")).toBe("Casco integral con visor");
    expect(markdownToText("a".repeat(200), 20)).toHaveLength(20);
  });

  it("la meta description saltea los títulos y arma oraciones con las viñetas", () => {
    const source = "## Envíos\n\nEnviamos a todo el país por **Correo Argentino**.\n\n- Despacho en 48 h hábiles\n- Seguí tu pedido online";
    expect(markdownToText(source)).toBe("Enviamos a todo el país por Correo Argentino. Despacho en 48 h hábiles. Seguí tu pedido online");
    expect(markdownToText("1. Primero\n2) Segundo\n> Cita")).toBe("Primero. Segundo. Cita");
  });
});

describe("tags visibles", () => {
  const now = new Date("2026-12-05T12:00:00Z");
  const tag = (over: Partial<TagWithPromotion> = {}): TagWithPromotion => ({
    id: "t1",
    label: "2X1",
    type: "BADGE",
    bgColor: "#FF0000",
    textColor: "#FFFFFF",
    active: true,
    promotion: null,
    ...over,
  });

  it("sin promoción, depende solo de si está activo", () => {
    expect(isTagVisible(tag(), now)).toBe(true);
    expect(isTagVisible(tag({ active: false }), now)).toBe(false);
  });

  it("con promoción, se oculta fuera de vigencia o si está inactiva", () => {
    const promo = (p: Partial<NonNullable<TagWithPromotion["promotion"]>>) => tag({ promotion: { active: true, startsAt: null, endsAt: null, ...p } });
    expect(isTagVisible(promo({}), now)).toBe(true);
    expect(isTagVisible(promo({ active: false }), now)).toBe(false);
    expect(isTagVisible(promo({ startsAt: new Date("2026-12-06T00:00:00Z") }), now)).toBe(false);
    expect(isTagVisible(promo({ endsAt: new Date("2026-12-04T23:59:59Z") }), now)).toBe(false);
    expect(isTagVisible(promo({ endsAt: now }), now)).toBe(true);
  });

  it("visibleTags no expone datos de la promoción", () => {
    expect(visibleTags([tag()], now)).toEqual([{ id: "t1", label: "2X1", type: "BADGE", bgColor: "#FF0000", textColor: "#FFFFFF" }]);
  });
});

describe("configuración pública", () => {
  const row = (over: Partial<StoreSettingsRow>): StoreSettingsRow =>
    ({
      storeName: "RDX Motos",
      pickupEnabled: false,
      pickupAddress: null,
      cashEnabled: false,
      transferDiscountEnabled: false,
      transferDiscountPercent: "0",
      cashDiscountEnabled: false,
      cashDiscountPercent: "0",
      shippingCost: "9000",
      freeShippingThreshold: null,
      benefits: null,
      ...over,
    }) as unknown as StoreSettingsRow;

  it("sin dirección de retiro, no hay retiro ni efectivo", () => {
    const s = toPublicSettings(row({ pickupEnabled: true, pickupAddress: "  ", cashEnabled: true }));
    expect(s.pickup).toBeNull();
    expect(s.cashEnabled).toBe(false);
    expect(s.cashDiscountPercent).toBeNull();
  });

  it("descuentos deshabilitados o en 0 no se muestran", () => {
    const s = toPublicSettings(
      row({ transferDiscountEnabled: true, transferDiscountPercent: "0" as never, cashDiscountEnabled: false, cashDiscountPercent: "15" as never }),
    );
    expect(s.transferDiscountPercent).toBeNull();
    expect(s.cashDiscountPercent).toBeNull();
    const on = toPublicSettings(row({ transferDiscountEnabled: true, transferDiscountPercent: "10" as never }));
    expect(on.transferDiscountPercent).toBe(10);
    expect(on.shippingCost).toBe(900_000);
  });

  it("beneficios: usa los cargados y si no, los de por defecto", () => {
    expect(toPublicSettings(row({})).benefits).toHaveLength(3);
    expect(toPublicSettings(row({ benefits: [{ title: "Cuotas", text: "" }] as never })).benefits).toEqual([{ title: "Cuotas", text: "" }]);
    expect(toPublicSettings(row({ benefits: "basura" as never })).benefits).toHaveLength(3);
    expect(toPublicSettings(null).storeName).toBe("RDX Motos");
  });

  it("link de WhatsApp con mensaje", () => {
    expect(whatsappLink("+54 9 351 123-4567", "Pedido RDX-000001")).toBe("https://wa.me/5493511234567?text=Pedido%20RDX-000001");
    expect(whatsappLink(null)).toBeNull();
  });
});

describe("variantes en la ficha", () => {
  const v = (id: string, color: string | null, size: string | null, stock: number): VariantOption => ({ id, color, size, stock, price: null });
  const variants = [v("a", "Negro", "M", 0), v("b", "Negro", "L", 2), v("c", "Rojo", "M", 1), v("d", "Blanco", "M", 0)];

  it("encuentra la combinación sin importar mayúsculas", () => {
    expect(findVariant(variants, "negro", "l")?.id).toBe("b");
    expect(findVariant(variants, "Negro", null)).toBeNull();
  });

  it("marca sin stock colores y talles por combinación", () => {
    expect(colorHasStock(variants, "Blanco")).toBe(false);
    expect(sizeHasStock(variants, "Negro", "M")).toBe(false);
    expect(sizeHasStock(variants, "Rojo", "M")).toBe(true);
    expect(sizeHasStock(variants, null, "M")).toBe(true);
  });

  it("elige el primer color con stock y el talle si queda uno solo", () => {
    expect(initialColor(variants)).toBe("Negro");
    expect(initialSize(variants, "Negro")).toBe("L");
    expect(initialSize(variants, "Rojo")).toBe("M");
  });

  it("producto sin colores ni talles: una sola variante", () => {
    const single = [v("x", null, null, 3)];
    expect(findVariant(single, null, null)?.id).toBe("x");
    expect(initialColor(single)).toBeNull();
  });

  it("galería: fotos del color elegido más las generales", () => {
    const imgs = [
      { id: "1", url: "/1", alt: "", color: null },
      { id: "2", url: "/2", alt: "", color: "Negro" },
      { id: "3", url: "/3", alt: "", color: "Rojo" },
    ];
    expect(imagesForColor(imgs, "Rojo").map((i) => i.id)).toEqual(["1", "3"]);
    expect(imagesForColor(imgs, null)).toHaveLength(3);
    expect(imagesForColor(imgs.slice(1), "Blanco")).toHaveLength(2);
  });
});
