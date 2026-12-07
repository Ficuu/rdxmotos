import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { decodeCsv, detectDelimiter, parseCsv } from "@/lib/catalog-import/csv";
import { decodeEntities, htmlToMarkdown } from "@/lib/catalog-import/html";
import { CatalogFormatError, parseTiendanubeCatalog } from "@/lib/catalog-import/tiendanube";

const FIXTURE = path.resolve(import.meta.dirname, "../fixtures/tiendanube/productos.csv");

describe("lectura del CSV", () => {
  it("decodifica UTF-8 con BOM y Windows-1252", () => {
    const utf8 = new TextEncoder().encode("﻿Nombre;Categorías\nCasco;Ñandú\n");
    expect(decodeCsv(utf8)).toBe("Nombre;Categorías\nCasco;Ñandú\n");
    // "Categorías" y "Ñandú" en Windows-1252 (como lo guarda Excel en Windows)
    const latin1 = Uint8Array.from([...Buffer.from("Categor"), 0xed, ...Buffer.from("as;"), 0xd1, ...Buffer.from("and"), 0xfa]);
    expect(decodeCsv(latin1)).toBe("Categorías;Ñandú");
  });

  it("detecta el separador por la primera línea, fuera de comillas", () => {
    expect(detectDelimiter("a;b;c\n1,2;3")).toBe(";");
    expect(detectDelimiter('"a;b",c,d\n')).toBe(",");
  });

  it("respeta comillas, comillas dobles, saltos de línea dentro de celdas y CRLF, y saltea filas vacías", () => {
    const text = 'id;desc\r\n1;"línea 1\r\nlínea ""2""; con punto y coma"\r\n;\r\n\r\n2;fin';
    expect(parseCsv(text)).toEqual([
      ["id", "desc"],
      ["1", 'línea 1\r\nlínea "2"; con punto y coma'],
      ["2", "fin"],
    ]);
  });
});

describe("descripciones HTML a Markdown", () => {
  it("convierte párrafos, negritas, listas, títulos y links, y quita imágenes y scripts", () => {
    const { markdown, removedMedia } = htmlToMarkdown(
      '<p><strong>PROMO 2X1</strong> por esta semana</p><p>Elegí <em>color</em>&nbsp;y talle.<br>Envío gratis.</p>' +
        "<ul><li>Calota de ABS</li><li> Visor &quot;antirrayas&quot; </li></ul><ol><li>Uno</li><li>Dos</li></ol>" +
        '<h1>Talles</h1><p>Ver <a href="https://example.com/talles">la tabla</a> o <a href="javascript:alert(1)">esto</a>.</p>' +
        '<img src="x.jpg"><iframe src="https://youtube.com/x"><p>no</p></iframe><script>alert("x")</script><style>p{}</style>',
    );
    expect(markdown).toBe(
      [
        "**PROMO 2X1** por esta semana",
        "",
        "Elegí *color* y talle.",
        "Envío gratis.",
        "",
        "- Calota de ABS",
        '- Visor "antirrayas"',
        "",
        "1. Uno",
        "2. Dos",
        "",
        "# Talles",
        "",
        "Ver [la tabla](https://example.com/talles) o esto.",
      ].join("\n"),
    );
    expect(removedMedia).toBe(2);
  });

  it("tolera HTML mal cerrado, spans con estilos y entidades numéricas", () => {
    expect(htmlToMarkdown('<div><span style="font-family:Bebas">CASCO <b>RH5</div> &#x1F525; &#225;').markdown).toBe("CASCO **RH5**\n\n🔥 á");
    expect(htmlToMarkdown("<p>   </p><p><strong> </strong></p>").markdown).toBe("");
    expect(decodeEntities("&amp;lt; &desconocida; &#0;")).toBe("&lt; &desconocida; ");
  });
});

describe("planilla de Tiendanube", () => {
  const parsed = parseTiendanubeCatalog(parseCsv(decodeCsv(readFileSync(FIXTURE))));
  const bySlug = (slug: string) => parsed.products.find((p) => p.slug === slug);
  const warningsOf = (slug: string | null) => parsed.warnings.filter((w) => w.slug === slug).map((w) => w.message);

  it("agrupa las variantes por identificador y toma color y talle de las propiedades de la primera fila", () => {
    const rh5 = bySlug("casco-halcon-rh5-2x1")!;
    expect(rh5).toMatchObject({
      row: 2,
      name: "CASCO HALCÓN RH5 2X1",
      price: "89990.00",
      compareAtPrice: "179980.00",
      active: true,
      brand: "Halcón",
      categories: [["Cascos", "Integrales"], ["Ofertas"]],
      weightGrams: 1500,
      heightCm: 25,
      widthCm: 30,
      lengthCm: 35,
    });
    expect(rh5.variants).toEqual([
      { color: "Negro", size: "M", sku: "RH5-NM", stock: 3, price: null },
      { color: "Negro", size: "L", sku: "RH5-NL", stock: 0, price: null },
      { color: "Rojo", size: "L", sku: "RH5-RL", stock: 1, price: null },
    ]);
    expect(rh5.description).toContain("**PROMOCIÓN 2X1**");
    expect(rh5.description).toContain("[tabla de talles](https://example.com/talles)");
    expect(warningsOf("casco-halcon-rh5-2x1")).toEqual([
      expect.stringContaining("parece una promoción"),
      "La descripción tenía una imagen o video incrustados: se quitaron.",
    ]);
  });

  it("variantes con precio distinto llevan precio propio; descripciones en texto plano conservan los saltos de línea", () => {
    const gloves = bySlug("guantes-touring")!;
    expect(gloves.price).toBe("25000.00");
    expect(gloves.compareAtPrice).toBeNull();
    expect(gloves.variants.map((v) => [v.size, v.price])).toEqual([
      ["M", null],
      ["XL", "27000.00"],
    ]);
    expect(gloves.description).toBe("Guantes de cuero.\nCon protecciones.");
  });

  it("stock vacío (sin límite en Tiendanube) se carga con el valor indicado y se avisa", () => {
    expect(bySlug("guantes-touring")!.variants.map((v) => v.stock)).toEqual([0, 0]);
    expect(warningsOf(null)).toContainEqual(expect.stringContaining("con stock sin límite en Tiendanube; se cargó 0: guantes-touring"));
    const withDefault = parseTiendanubeCatalog(parseCsv(decodeCsv(readFileSync(FIXTURE))), { unlimitedStock: 10 });
    expect(withDefault.products.find((p) => p.slug === "guantes-touring")!.variants.map((v) => v.stock)).toEqual([10, 10]);
  });

  it("corrige identificadores inválidos, recorta categorías de tres niveles y respeta 'Mostrar en tienda'", () => {
    const jacket = bySlug("campera-viento")!;
    expect(jacket).toMatchObject({ sourceSlug: "Campera Viento", price: "120000.50", active: false, categories: [["Indumentaria", "Camperas"]] });
    expect(jacket.variants).toEqual([{ color: null, size: null, sku: null, stock: 2, price: null }]);
    expect(warningsOf("Campera Viento")).toEqual([
      expect.stringContaining('se usa "campera-viento"'),
      expect.stringContaining("más de dos niveles"),
    ]);
  });

  it("no importa productos sin precio válido ni filas sin identificador, y lo avisa", () => {
    expect(bySlug("sin-precio")).toBeUndefined();
    expect(warningsOf("sin-precio")).toEqual(['Precio "consultar" inválido: el producto no se importa.']);
    expect(parsed.warnings).toContainEqual({ row: 9, slug: null, message: 'Fila sin "Identificador de URL": se ignora.' });
    expect(parsed.products.map((p) => p.slug)).toEqual(["casco-halcon-rh5-2x1", "guantes-touring", "campera-viento", "cubre-calzado"]);
  });

  it("propiedades que no son color ni talle, promo mayor al precio y stock inválido", () => {
    const covers = bySlug("cubre-calzado")!;
    expect(covers.variants).toEqual([{ color: null, size: "PVC", sku: null, stock: 0, price: null }]);
    expect(covers.compareAtPrice).toBeNull();
    expect(warningsOf("cubre-calzado")).toEqual([
      'La propiedad "Material" no es color ni talle: se carga como talle.',
      "El precio promocional no es menor que el precio: se ignora.",
      'Stock "abc" inválido: se carga 0.',
    ]);
    expect(covers.categories).toEqual([["Indumentaria"]]);
  });

  it("avisa los productos con envío sin cargo y las columnas desconocidas", () => {
    expect(warningsOf(null)).toContainEqual(expect.stringContaining('1 producto(s) tenían "Envío sin cargo"'));
    const extra = parseTiendanubeCatalog([["Identificador de URL", "Nombre", "Precio", "Color favorito"], ["a-b", "Casco", "100", "x"]]);
    expect(extra.warnings[0]).toEqual({ row: 1, slug: null, message: 'Columnas que no se reconocen y se ignoran: "Color favorito".' });
  });

  it("rechaza planillas que no son de productos de Tiendanube", () => {
    expect(() => parseTiendanubeCatalog([["Nombre", "Precio"]])).toThrow(CatalogFormatError);
    expect(() => parseTiendanubeCatalog([])).toThrow("La planilla está vacía.");
  });

  it("variantes repetidas y SKU con talle y color combinados con una tercera propiedad", () => {
    const head = ["Identificador de URL", "Nombre", "Precio", "Nombre de propiedad 1", "Valor de propiedad 1", "Nombre de propiedad 2", "Valor de propiedad 2", "Nombre de propiedad 3", "Valor de propiedad 3", "Stock"];
    const result = parseTiendanubeCatalog([
      head,
      ["casco-x", "Casco X", "100", "Talle", "M", "Color", "negro", "Visor", "Oscuro", "1"],
      ["casco-x", "", "100", "", "M", "", "negro", "", "Oscuro", "2"],
      ["casco-x", "", "100", "", "M", "", "negro", "", "Claro", "3"],
    ]);
    expect(result.products[0]!.variants.map((v) => [v.color, v.size, v.stock])).toEqual([
      ["Negro", "M / Oscuro", 1],
      ["Negro", "M / Claro", 3],
    ]);
    expect(result.warnings.map((w) => w.message)).toEqual([
      'La propiedad "Visor" no es color ni talle: se suma al talle.',
      "Variante repetida (Negro, M / Oscuro): se usa la primera.",
      "Producto sin categoría: no va a aparecer en los listados por categoría.",
    ]);
  });
});
