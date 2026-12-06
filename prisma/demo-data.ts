/**
 * Datos de demostración: catálogo, promociones, banners, páginas y pedidos de ejemplo para probar la tienda
 * y el panel sin cargar nada a mano. Todo es ficticio (marcas inventadas, clientes @example.com).
 *
 * Solo se carga sobre una base sin productos ni pedidos: nunca mezcla datos de prueba con datos reales.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import type { PrismaClient } from "@/generated/prisma/client";
import { createOrder, type Agency } from "@/lib/orders/create-order";
import { dispatchManually } from "@/lib/orders/dispatch";
import { collectCashAndDeliver, confirmPayment, transitionOrder } from "@/lib/orders/transition";
import { checkoutSchema } from "@/lib/validation/checkout";
import { createWithdrawalRequest } from "@/lib/withdrawal/withdrawal";

export class DemoDataError extends Error {}

export interface DemoOptions {
  /** Carpeta donde se guardan las imágenes (la misma que usa la tienda: UPLOADS_DIR). */
  uploadsDir: string;
  /** Momento de referencia para las fechas de los pedidos. */
  now?: Date;
}

export interface DemoSummary {
  categories: number;
  brands: number;
  products: number;
  variants: number;
  images: number;
  promotions: number;
  slides: number;
  orders: number;
  withdrawals: number;
  subscribers: number;
}

// ─────────────────────────── Imágenes ───────────────────────────

type Shape = "integral" | "flip" | "open" | "jacket" | "gloves" | "pants" | "intercom" | "lock";

const COLORS: Record<string, string> = {
  Negro: "#1c1c1c",
  Blanco: "#f4f4f4",
  Rojo: "#c8102e",
  Gris: "#7a7d80",
  Azul: "#1f4e9c",
  "Amarillo flúor": "#d6e81e",
};

const OUTLINE = 'stroke="#00000040" stroke-width="6" stroke-linejoin="round"';

function shapeSvg(shape: Shape, fill: string): string {
  const dark = "#2a2a2a";
  switch (shape) {
    case "integral":
      return `<path d="M210 610 C210 330 390 200 560 200 C770 200 830 390 830 540 L830 700 C830 745 800 770 755 770 L290 770 C240 770 210 740 210 690 Z" fill="${fill}" ${OUTLINE}/>
        <path d="M470 380 C600 350 770 390 810 470 L810 575 L500 575 C455 530 445 430 470 380 Z" fill="${dark}" opacity="0.88"/>
        <rect x="560" y="640" width="200" height="22" rx="11" fill="${dark}" opacity="0.5"/>`;
    case "flip":
      return `<path d="M210 610 C210 330 390 200 560 200 C770 200 830 390 830 540 L830 700 C830 745 800 770 755 770 L290 770 C240 770 210 740 210 690 Z" fill="${fill}" ${OUTLINE}/>
        <path d="M470 380 C600 350 770 390 810 470 L810 575 L500 575 C455 530 445 430 470 380 Z" fill="${dark}" opacity="0.88"/>
        <circle cx="400" cy="560" r="34" fill="${dark}" opacity="0.6"/>
        <path d="M430 600 L830 600" stroke="${dark}" stroke-width="10" opacity="0.45"/>`;
    case "open":
      return `<path d="M230 640 C230 340 400 220 560 220 C740 220 800 380 800 520 L800 640 Z" fill="${fill}" ${OUTLINE}/>
        <path d="M500 400 C620 380 760 420 790 480 L790 660 L520 660 C480 600 470 450 500 400 Z" fill="#9fc6e0" opacity="0.55"/>
        <rect x="230" y="630" width="300" height="40" rx="18" fill="${dark}" opacity="0.7"/>`;
    case "jacket":
      return `<path d="M360 220 L640 220 L780 300 L860 640 L770 670 L720 460 L720 800 L280 800 L280 460 L230 670 L140 640 L220 300 Z" fill="${fill}" ${OUTLINE}/>
        <path d="M440 220 L500 300 L560 220" fill="none" stroke="${dark}" stroke-width="14" opacity="0.6"/>
        <path d="M500 300 L500 800" stroke="${dark}" stroke-width="10" opacity="0.55"/>
        <rect x="300" y="520" width="140" height="24" rx="10" fill="${dark}" opacity="0.35"/>`;
    case "gloves":
      return `<g ${OUTLINE}>
        <rect x="300" y="430" width="400" height="330" rx="80" fill="${fill}"/>
        <rect x="310" y="210" width="78" height="290" rx="39" fill="${fill}"/>
        <rect x="405" y="180" width="78" height="320" rx="39" fill="${fill}"/>
        <rect x="500" y="190" width="78" height="310" rx="39" fill="${fill}"/>
        <rect x="595" y="230" width="78" height="270" rx="39" fill="${fill}"/>
        <rect x="150" y="440" width="230" height="86" rx="43" transform="rotate(-35 265 483)" fill="${fill}"/>
      </g>
      <rect x="330" y="470" width="340" height="60" rx="24" fill="${dark}" opacity="0.4"/>`;
    case "pants":
      return `<path d="M320 180 L680 180 L740 830 L580 830 L500 420 L420 830 L260 830 Z" fill="${fill}" ${OUTLINE}/>
        <rect x="320" y="180" width="360" height="50" fill="${dark}" opacity="0.35"/>
        <rect x="300" y="520" width="90" height="120" rx="20" fill="${dark}" opacity="0.3"/>
        <rect x="610" y="520" width="90" height="120" rx="20" fill="${dark}" opacity="0.3"/>`;
    case "intercom":
      return `<rect x="300" y="330" width="400" height="300" rx="70" fill="${fill}" ${OUTLINE}/>
        <circle cx="500" cy="480" r="90" fill="${dark}" opacity="0.6"/>
        <circle cx="500" cy="480" r="40" fill="#c8102e"/>
        <rect x="660" y="230" width="26" height="140" rx="13" fill="${dark}"/>`;
    case "lock":
      return `<path d="M380 470 L380 360 C380 240 620 240 620 360 L620 470" fill="none" stroke="#9a9a9a" stroke-width="44"/>
        <rect x="300" y="450" width="400" height="320" rx="50" fill="${fill}" ${OUTLINE}/>
        <circle cx="500" cy="590" r="38" fill="${dark}"/>`;
  }
}

async function productImage(shape: Shape, color: string): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000">
    <rect width="1000" height="1000" fill="#ececec"/>
    <ellipse cx="500" cy="870" rx="330" ry="34" fill="#00000018"/>
    ${shapeSvg(shape, color)}
  </svg>`;
  return sharp(Buffer.from(svg)).webp({ quality: 82 }).toBuffer();
}

async function slideImage(width: number, height: number, accent: string, shape: Shape): Promise<Buffer> {
  const scale = Math.min(width, height) / 1000;
  const x = width - 1000 * scale * (width > height ? 1.05 : 0.95);
  const y = height > width ? height - 1000 * scale : 0;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#111"/><stop offset="1" stop-color="#2b2b2b"/></linearGradient></defs>
    <rect width="${width}" height="${height}" fill="url(#g)"/>
    <polygon points="${width * 0.08},${height} ${width * 0.42},0 ${width * 0.5},0 ${width * 0.16},${height}" fill="${accent}" opacity="0.9"/>
    <polygon points="${width * 0.2},${height} ${width * 0.54},0 ${width * 0.57},0 ${width * 0.23},${height}" fill="${accent}" opacity="0.5"/>
    <g transform="translate(${x} ${y}) scale(${scale})">${shapeSvg(shape, accent)}</g>
  </svg>`;
  return sharp(Buffer.from(svg)).webp({ quality: 80 }).toBuffer();
}

async function saveDemoImage(uploadsDir: string, subdir: "products" | "slides", name: string, bytes: Buffer): Promise<string> {
  const dir = path.resolve(uploadsDir, subdir);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), bytes);
  return `/uploads/${subdir}/${name}`;
}

// ─────────────────────────── Catálogo ───────────────────────────

interface DemoProduct {
  name: string;
  slug: string;
  description: string;
  brand: string;
  category: string;
  shape: Shape;
  price: number;
  compareAtPrice?: number;
  colors: (string | null)[];
  sizes: (string | null)[];
  featured?: boolean;
  soldOut?: boolean;
  tags?: string[];
  package: [grams: number, lengthCm: number, widthCm: number, heightCm: number];
}

const HELMET_SIZES = ["S", "M", "L", "XL"];
const HELMET_BOX: DemoProduct["package"] = [1700, 36, 30, 30];

const PRODUCTS: DemoProduct[] = [
  {
    name: "Casco integral Andes Cumbre",
    slug: "casco-integral-andes-cumbre",
    description:
      "Casco integral de policarbonato con **visor antiempañante** y pantalla solar interna.\n\n- Interior desmontable y lavable\n- Cierre micrométrico\n- Peso aproximado: 1450 g",
    brand: "andes",
    category: "integrales",
    shape: "integral",
    price: 129990,
    compareAtPrice: 149990,
    colors: ["Negro", "Blanco", "Rojo"],
    sizes: HELMET_SIZES,
    featured: true,
    package: HELMET_BOX,
  },
  {
    name: "Casco integral Norte Racing Veloz",
    slug: "casco-integral-norte-racing-veloz",
    description: "Casco deportivo de fibra con alerón trasero y ventilación regulable.\n\n- Visor con preparación pinlock\n- Doble D de acero",
    brand: "norte-racing",
    category: "integrales",
    shape: "integral",
    price: 185000,
    colors: ["Negro", "Amarillo flúor"],
    sizes: HELMET_SIZES,
    featured: true,
    tags: ["envio"],
    package: HELMET_BOX,
  },
  {
    name: "Casco rebatible Pampa Moto Travesía",
    slug: "casco-rebatible-pampa-moto-travesia",
    description: "Casco rebatible para viajes largos, con mentonera de apertura frontal y pantalla solar.",
    brand: "pampa-moto",
    category: "rebatibles",
    shape: "flip",
    price: 159990,
    colors: ["Gris", "Negro"],
    sizes: ["M", "L", "XL"],
    featured: true,
    package: HELMET_BOX,
  },
  {
    name: "Casco rebatible Andes Ruta",
    slug: "casco-rebatible-andes-ruta",
    description: "Rebatible liviano para uso diario. Interior hipoalergénico.",
    brand: "andes",
    category: "rebatibles",
    shape: "flip",
    price: 142500,
    compareAtPrice: 165000,
    colors: ["Blanco"],
    sizes: ["M", "L"],
    package: HELMET_BOX,
  },
  {
    name: "Casco abierto Pampa Moto Urbano",
    slug: "casco-abierto-pampa-moto-urbano",
    description: "Casco abierto con visor largo, ideal para ciudad.",
    brand: "pampa-moto",
    category: "abiertos",
    shape: "open",
    price: 69990,
    colors: ["Negro", "Rojo", "Azul"],
    sizes: ["S", "M", "L"],
    featured: true,
    tags: ["2x1-badge", "2x1-promo"],
    package: [1200, 32, 28, 26],
  },
  {
    name: "Casco abierto Andes Clásico",
    slug: "casco-abierto-andes-clasico",
    description: "Casco abierto de estilo clásico. Sin stock por el momento.",
    brand: "andes",
    category: "abiertos",
    shape: "open",
    price: 58990,
    colors: ["Negro"],
    sizes: ["M", "L"],
    soldOut: true,
    package: [1100, 32, 28, 26],
  },
  {
    name: "Campera Norte Racing Viento",
    slug: "campera-norte-racing-viento",
    description: "Campera de cordura con protecciones en hombros y codos, forro térmico desmontable y paneles de ventilación.",
    brand: "norte-racing",
    category: "camperas",
    shape: "jacket",
    price: 210000,
    colors: ["Negro"],
    sizes: ["S", "M", "L", "XL", "XXL"],
    featured: true,
    tags: ["camperas"],
    package: [1600, 40, 32, 12],
  },
  {
    name: "Campera Pampa Moto Lluvia",
    slug: "campera-pampa-moto-lluvia",
    description: "Campera impermeable de alta visibilidad, con bandas reflectivas.",
    brand: "pampa-moto",
    category: "camperas",
    shape: "jacket",
    price: 98000,
    colors: ["Negro", "Amarillo flúor"],
    sizes: ["M", "L", "XL"],
    tags: ["camperas"],
    package: [900, 35, 28, 8],
  },
  {
    name: "Guantes Andes Verano",
    slug: "guantes-andes-verano",
    description: "Guantes de malla con nudillos rígidos y palma reforzada.",
    brand: "andes",
    category: "guantes",
    shape: "gloves",
    price: 24990,
    colors: ["Negro", "Rojo"],
    sizes: ["S", "M", "L", "XL"],
    tags: ["2x1-badge", "2x1-promo"],
    package: [250, 25, 15, 5],
  },
  {
    name: "Guantes Norte Racing Invierno",
    slug: "guantes-norte-racing-invierno",
    description: "Guantes térmicos e impermeables con puño largo.",
    brand: "norte-racing",
    category: "guantes",
    shape: "gloves",
    price: 32990,
    compareAtPrice: 38990,
    colors: ["Negro"],
    sizes: ["M", "L", "XL"],
    package: [300, 28, 16, 6],
  },
  {
    name: "Pantalón Pampa Moto Cordura",
    slug: "pantalon-pampa-moto-cordura",
    description: "Pantalón de cordura con protecciones en rodillas y cadera.",
    brand: "pampa-moto",
    category: "pantalones",
    shape: "pants",
    price: 115000,
    colors: ["Negro", "Gris"],
    sizes: ["38", "40", "42", "44", "46"],
    package: [1200, 40, 30, 8],
  },
  {
    name: "Intercomunicador Andes Duo",
    slug: "intercomunicador-andes-duo",
    description: "Intercomunicador bluetooth para dos cascos, con radio FM y hasta 12 horas de batería.",
    brand: "andes",
    category: "accesorios",
    shape: "intercom",
    price: 89990,
    colors: [null],
    sizes: [null],
    featured: true,
    tags: ["envio"],
    package: [400, 20, 15, 10],
  },
  {
    name: "Traba disco Norte Racing",
    slug: "traba-disco-norte-racing",
    description: "Traba disco de acero con alarma sonora.",
    brand: "norte-racing",
    category: "accesorios",
    shape: "lock",
    price: 27990,
    colors: ["Amarillo flúor"],
    sizes: [null],
    package: [500, 15, 10, 8],
  },
];

function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function sku(slug: string, color: string | null, size: string | null): string {
  const base = slug
    .split("-")
    .map((w) => w.slice(0, 3))
    .join("");
  return ["DEMO", base, color && slugify(color).replace(/-/g, "").slice(0, 3), size && slugify(size)]
    .filter(Boolean)
    .join("-")
    .toUpperCase();
}

/** Stock fijo pero variado; el último talle de algunos productos queda en 0 para ver "sin stock". */
function stockFor(productIndex: number, colorIndex: number, sizeIndex: number, sizes: number): number {
  if (productIndex % 3 === 1 && sizeIndex === sizes - 1 && sizes > 1) return 0;
  return ((productIndex * 7 + colorIndex * 5 + sizeIndex * 3) % 8) + 3;
}

async function loadCatalog(db: PrismaClient, uploadsDir: string, now: Date): Promise<Pick<DemoSummary, "variants" | "images">> {
  const categories = [
    { key: "cascos", name: "Cascos", parent: null, sort: 0, description: "Integrales, rebatibles y abiertos." },
    { key: "integrales", name: "Integrales", parent: "cascos", sort: 0 },
    { key: "rebatibles", name: "Rebatibles", parent: "cascos", sort: 1 },
    { key: "abiertos", name: "Abiertos", parent: "cascos", sort: 2 },
    { key: "indumentaria", name: "Indumentaria", parent: null, sort: 1, description: "Camperas, guantes y pantalones." },
    { key: "camperas", name: "Camperas", parent: "indumentaria", sort: 0 },
    { key: "guantes", name: "Guantes", parent: "indumentaria", sort: 1 },
    { key: "pantalones", name: "Pantalones", parent: "indumentaria", sort: 2 },
    { key: "accesorios", name: "Accesorios", parent: null, sort: 2 },
  ];
  const categoryIds = new Map<string, string>();
  for (const c of categories) {
    const created = await db.category.create({
      data: {
        name: c.name,
        slug: c.key,
        description: c.description ?? null,
        parentId: c.parent ? categoryIds.get(c.parent)! : null,
        sortOrder: c.sort,
      },
    });
    categoryIds.set(c.key, created.id);
  }

  const brandIds = new Map<string, string>();
  for (const [slug, name] of [
    ["andes", "Andes"],
    ["pampa-moto", "Pampa Moto"],
    ["norte-racing", "Norte Racing"],
  ] as const) {
    brandIds.set(slug, (await db.brand.create({ data: { name, slug } })).id);
  }

  const twoForOne = await db.promotion.create({
    data: { name: "2x1 en seleccionados", type: "BUY_X_PAY_Y", config: { buy: 2, pay: 1, scope: "TAGGED" } },
  });
  const freeShipping = await db.promotion.create({
    data: { name: "Envío gratis en seleccionados", type: "FREE_SHIPPING_OVER", config: { minSubtotal: 0, scope: "TAGGED" } },
  });
  const jackets = await db.promotion.create({
    data: {
      name: "Semana de camperas",
      type: "PERCENTAGE",
      config: { percent: 15, scope: "TAGGED" },
      startsAt: new Date(now.getTime() - 2 * DAY),
      endsAt: new Date(now.getTime() + 14 * DAY),
    },
  });
  const tagIds = new Map<string, string>();
  const tags = [
    { key: "2x1-badge", label: "2X1", type: "BADGE", bg: "#C8102E", fg: "#FFFFFF", promotionId: twoForOne.id },
    { key: "2x1-promo", label: "¡Llevá 2 y pagá 1!", type: "PROMO", bg: "#C8102E", fg: "#FFFFFF", promotionId: twoForOne.id },
    { key: "envio", label: "ENVÍO GRATIS", type: "BADGE", bg: "#111111", fg: "#FFFFFF", promotionId: freeShipping.id },
    { key: "camperas", label: "15% OFF", type: "BADGE", bg: "#F2C200", fg: "#111111", promotionId: jackets.id },
  ] as const;
  for (const [i, t] of tags.entries()) {
    const created = await db.tag.create({
      data: { label: t.label, type: t.type, bgColor: t.bg, textColor: t.fg, promotionId: t.promotionId, sortOrder: i },
    });
    tagIds.set(t.key, created.id);
  }

  let variants = 0;
  let images = 0;
  for (const [pi, p] of PRODUCTS.entries()) {
    const [weightGrams, lengthCm, widthCm, heightCm] = p.package;
    const product = await db.product.create({
      data: {
        name: p.name,
        slug: p.slug,
        description: p.description,
        brandId: brandIds.get(p.brand)!,
        price: p.price,
        compareAtPrice: p.compareAtPrice ?? null,
        featured: p.featured ?? false,
        sortOrder: pi,
        weightGrams,
        lengthCm,
        widthCm,
        heightCm,
        categories: { connect: [{ id: categoryIds.get(p.category)! }] },
        tags: { connect: (p.tags ?? []).map((t) => ({ id: tagIds.get(t)! })) },
      },
    });

    for (const [ci, color] of p.colors.entries()) {
      const bytes = await productImage(p.shape, COLORS[color ?? "Negro"] ?? "#1c1c1c");
      const file = `demo-${p.slug}${color ? `-${slugify(color)}` : ""}.webp`;
      const url = await saveDemoImage(uploadsDir, "products", file, bytes);
      await db.productImage.create({
        data: { productId: product.id, url, alt: color ? `${p.name} ${color}` : p.name, color, sortOrder: ci },
      });
      images++;

      for (const [si, size] of p.sizes.entries()) {
        await db.productVariant.create({
          data: {
            productId: product.id,
            color,
            size,
            sku: sku(p.slug, color, size),
            stock: p.soldOut ? 0 : stockFor(pi, ci, si, p.sizes.length),
            sortOrder: ci * 10 + si,
          },
        });
        variants++;
      }
    }
  }
  return { variants, images };
}

// ─────────────────────────── Tienda ───────────────────────────

const EXAMPLE_NOTE = "_Texto de ejemplo cargado con los datos de demostración. Reemplazalo desde el panel antes de abrir la tienda._";

const DEMO_PAGES = [
  {
    slug: "politicas-de-envio",
    title: "Políticas de envío",
    content: `${EXAMPLE_NOTE}

## Envíos a todo el país

Enviamos con Correo Argentino a domicilio o a sucursal. El costo se calcula en el checkout y es gratis en compras desde el monto indicado en la tienda.

## Plazos

Despachamos dentro de las 48 horas hábiles de confirmado el pago. El plazo de entrega depende del destino.`,
  },
  {
    slug: "politica-de-devolucion",
    title: "Política de devolución",
    content: `${EXAMPLE_NOTE}

## Cambios

Podés cambiar talle o color dentro de los 30 días, con el producto sin uso y en su caja original.

## Arrepentimiento

Podés revocar la compra dentro de los 10 días corridos con el [botón de arrepentimiento](/arrepentimiento).`,
  },
  {
    slug: "terminos-del-servicio",
    title: "Términos del servicio",
    content: `${EXAMPLE_NOTE}

## Precios

Los precios están expresados en pesos argentinos e incluyen IVA.

## Medios de pago

Transferencia bancaria o efectivo al retirar en el local.`,
  },
];

async function loadStore(db: PrismaClient, uploadsDir: string): Promise<number> {
  const settings = {
    storeName: "RDX Motos",
    phone: "351 555-0100",
    whatsapp: "5493515550100",
    email: "tienda@example.com",
    instagram: "https://www.instagram.com/example",
    city: "Córdoba",
    promoBarText: "Envío gratis en compras desde $150.000 · 10% OFF pagando por transferencia",
    benefits: [
      { title: "Envíos a todo el país", text: "A domicilio o a sucursal de Correo Argentino" },
      { title: "10% OFF por transferencia", text: "El descuento se aplica en el checkout" },
      { title: "15% OFF en efectivo", text: "Retirando en el local" },
      { title: "Cambios sin vueltas", text: "Dentro de los 30 días" },
    ],
    bankName: "Banco de Ejemplo",
    bankCbu: "0000000000000000000000",
    bankAlias: "RDX.DEMO.ALIAS",
    bankHolder: "Titular de ejemplo",
    bankHolderTaxId: "20000000001",
    transferDiscountEnabled: true,
    transferDiscountPercent: 10,
    cashEnabled: true,
    cashDiscountEnabled: true,
    cashDiscountPercent: 15,
    pickupEnabled: true,
    pickupAddress: "Calle de Ejemplo 1234, Córdoba",
    pickupHours: "Lunes a viernes de 9 a 18, sábados de 9 a 13",
    pickupInstructions: "Traé el número de pedido y un documento.",
    shippingCost: 9000,
    freeShippingThreshold: 150000,
    unpaidOrderExpiryHours: 48,
  };
  await db.storeSettings.upsert({ where: { id: 1 }, create: { id: 1, ...settings }, update: settings });

  const slides = [
    { name: "demo-slide-cascos", accent: "#C8102E", shape: "integral" as const, alt: "Cascos integrales", link: "/productos/cascos" },
    { name: "demo-slide-camperas", accent: "#F2C200", shape: "jacket" as const, alt: "Semana de camperas: 15% OFF", link: "/productos/indumentaria/camperas" },
  ];
  for (const [i, s] of slides.entries()) {
    const imageUrl = await saveDemoImage(uploadsDir, "slides", `${s.name}.webp`, await slideImage(1920, 720, s.accent, s.shape));
    const mobileImageUrl = await saveDemoImage(uploadsDir, "slides", `${s.name}-mobile.webp`, await slideImage(800, 1000, s.accent, s.shape));
    await db.heroSlide.create({ data: { imageUrl, mobileImageUrl, alt: s.alt, linkUrl: s.link, sortOrder: i } });
  }

  for (const page of DEMO_PAGES) {
    await db.page.upsert({
      where: { slug: page.slug },
      create: { ...page, published: true },
      update: { title: page.title, content: page.content, published: true },
    });
  }

  await db.newsletterSubscriber.createMany({
    data: [
      { email: "martina.rios@example.com", name: "Martina Ríos" },
      { email: "joaquin.paz@example.com" },
      { email: "sofia.luna@example.com", name: "Sofía Luna", unsubscribedAt: new Date() },
    ],
  });
  return slides.length;
}

// ─────────────────────────── Pedidos ───────────────────────────

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

const DEMO_AGENCY: Agency = { id: "DEMO01", name: "Sucursal de ejemplo", address: "Av. de Ejemplo 500, Rosario" };

async function variantId(db: PrismaClient, slug: string, color: string | null, size: string | null): Promise<string> {
  const v = await db.productVariant.findFirstOrThrow({ where: { product: { slug }, color, size }, select: { id: true } });
  return v.id;
}

const HOME_CORDOBA = {
  method: "HOME",
  street: "Av. Siempre Viva",
  streetNumber: "742",
  city: "Córdoba",
  provinceCode: "X",
  postalCode: "5000",
} as const;

async function loadOrders(db: PrismaClient, now: Date): Promise<{ orders: number; withdrawals: number }> {
  const at = (ms: number) => new Date(now.getTime() - ms);
  const place = async (body: Record<string, unknown>, createdAt: Date) => {
    const input = checkoutSchema.parse(body);
    return createOrder(db, input, { now: createdAt, resolveAgency: async () => DEMO_AGENCY });
  };
  const items = async (...lines: [slug: string, color: string | null, size: string | null, quantity: number][]) =>
    Promise.all(lines.map(async ([slug, color, size, quantity]) => ({ variantId: await variantId(db, slug, color, size), quantity })));

  // Se crean del más viejo al más nuevo para que la numeración siga las fechas.
  // 1. Entregado (envío a domicilio). Tiene una solicitud de arrepentimiento.
  const delivered = await place(
    {
      customer: { name: "Nicolás Romero", email: "nicolas.romero@example.com", phone: "351 555-0106" },
      delivery: HOME_CORDOBA,
      paymentMethod: "TRANSFER",
      items: await items(["pantalon-pampa-moto-cordura", "Negro", "42", 1]),
    },
    at(8 * DAY),
  );
  await confirmPayment(db, delivered.id, { reference: "Op. 0001102" }, { now: at(8 * DAY - 2 * HOUR) });
  await transitionOrder(db, delivered.id, "PREPARING", { now: at(7 * DAY) });
  await dispatchManually(db, delivered.id, "DEMO000000002AR", { now: at(6 * DAY) });
  await transitionOrder(db, delivered.id, "DELIVERED", { now: at(4 * DAY) });

  // 2. Retiro en el local pagado en efectivo.
  const pickedUp = await place(
    {
      customer: { name: "Agustina Díaz", email: "agustina.diaz@example.com", phone: "351 555-0107" },
      delivery: { method: "PICKUP" },
      paymentMethod: "CASH",
      items: await items(["traba-disco-norte-racing", "Amarillo flúor", null, 1]),
    },
    at(6 * DAY),
  );
  await collectCashAndDeliver(db, pickedUp.id, {}, { now: at(5 * DAY) });

  // 3. Despachado con número de seguimiento cargado a mano.
  const shipped = await place(
    {
      customer: { name: "Camila Torres", email: "camila.torres@example.com", phone: "261 555-0105" },
      delivery: { ...HOME_CORDOBA, street: "Av. San Martín", streetNumber: "1500", city: "Mendoza", provinceCode: "M", postalCode: "5500" },
      paymentMethod: "TRANSFER",
      items: await items(["casco-abierto-pampa-moto-urbano", "Rojo", "M", 2]),
    },
    at(5 * DAY),
  );
  await confirmPayment(db, shipped.id, { reference: "Op. 0001198" }, { now: at(5 * DAY - 6 * HOUR) });
  await transitionOrder(db, shipped.id, "PREPARING", { now: at(4 * DAY) });
  await dispatchManually(db, shipped.id, "DEMO000000001AR", { now: at(3 * DAY) });

  // 4. Cancelado por falta de pago (no cambia el stock: se descuenta recién al confirmar el pago).
  const cancelled = await place(
    {
      customer: { name: "Federico Castro", email: "federico.castro@example.com", phone: "351 555-0108" },
      delivery: HOME_CORDOBA,
      paymentMethod: "TRANSFER",
      items: await items(["guantes-norte-racing-invierno", "Negro", "M", 1]),
    },
    at(4 * DAY),
  );
  await transitionOrder(db, cancelled.id, "CANCELLED", { now: at(2 * DAY), note: "No se recibió el pago" });

  // 5. En preparación, envío a sucursal.
  const preparing = await place(
    {
      customer: { name: "Matías Sosa", email: "matias.sosa@example.com", phone: "341 555-0104" },
      delivery: { method: "BRANCH", agencyId: DEMO_AGENCY.id, provinceCode: "S" },
      paymentMethod: "TRANSFER",
      items: await items(["casco-rebatible-pampa-moto-travesia", "Gris", "L", 1], ["intercomunicador-andes-duo", null, null, 1]),
    },
    at(3 * DAY),
  );
  await confirmPayment(db, preparing.id, { reference: "Op. 0001250" }, { now: at(3 * DAY - 4 * HOUR) });
  await transitionOrder(db, preparing.id, "PREPARING", { now: at(2 * DAY) });

  // 6. Pagado por transferencia, a domicilio en otra provincia.
  const paid = await place(
    {
      customer: { name: "Valentina Herrera", email: "valentina.herrera@example.com", phone: "11 5555-0103", dni: "30111222" },
      delivery: { ...HOME_CORDOBA, street: "Calle Falsa", streetNumber: "123", floor: "2", apartment: "B", city: "La Plata", provinceCode: "B", postalCode: "1900" },
      paymentMethod: "TRANSFER",
      items: await items(["campera-norte-racing-viento", "Negro", "M", 1]),
    },
    at(2 * DAY),
  );
  await confirmPayment(db, paid.id, { reference: "Op. 0001234" }, { now: at(1 * DAY) });

  // 7. Transferencia pendiente de pago (recién hecho).
  await place(
    {
      customer: { name: "Lucía Gómez", email: "lucia.gomez@example.com", phone: "351 555-0101" },
      delivery: HOME_CORDOBA,
      paymentMethod: "TRANSFER",
      items: await items(["casco-integral-andes-cumbre", "Negro", "M", 1]),
    },
    at(3 * HOUR),
  );

  // 8. Efectivo con retiro, pendiente.
  await place(
    {
      customer: { name: "Diego Fernández", email: "diego.fernandez@example.com", phone: "351 555-0102" },
      delivery: { method: "PICKUP" },
      paymentMethod: "CASH",
      items: await items(["guantes-andes-verano", "Negro", "L", 1], ["guantes-andes-verano", "Rojo", "L", 1]),
      customerNotes: "Paso a retirar el sábado a la mañana.",
    },
    at(1 * HOUR),
  );

  await createWithdrawalRequest(db, {
    name: "Nicolás Romero",
    email: "nicolas.romero@example.com",
    phone: "351 555-0106",
    orderNumber: String(delivered.number),
    comment: "El pantalón me quedó grande y prefiero devolverlo.",
  });

  return { orders: 8, withdrawals: 1 };
}

// ─────────────────────────── Entrada ───────────────────────────

/** Carga todos los datos de demostración. Falla si ya hay productos o pedidos. */
export async function loadDemoData(db: PrismaClient, options: DemoOptions): Promise<DemoSummary> {
  const now = options.now ?? new Date();
  const [products, orders] = await Promise.all([db.product.count(), db.order.count()]);
  if (products > 0 || orders > 0) {
    throw new DemoDataError(
      `La base ya tiene ${products} producto(s) y ${orders} pedido(s). Los datos de demostración solo se cargan sobre una base vacía.`,
    );
  }

  const slides = await loadStore(db, options.uploadsDir);
  const { variants, images } = await loadCatalog(db, options.uploadsDir, now);
  const { orders: createdOrders, withdrawals } = await loadOrders(db, now);

  return {
    categories: await db.category.count(),
    brands: await db.brand.count(),
    products: PRODUCTS.length,
    variants,
    images,
    promotions: await db.promotion.count(),
    slides,
    orders: createdOrders,
    withdrawals,
    subscribers: await db.newsletterSubscriber.count(),
  };
}
