import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { quoteCart } from "@/lib/cart/quote";

/** Requiere DATABASE_URL_TEST (ver orders.test.ts). Borra los datos de esa base. */
const url = process.env.DATABASE_URL_TEST;
const NOW = new Date("2026-12-05T12:00:00Z");
const TABLES = [
  "shipment_events", "shipments", "payments", "order_status_history", "order_items", "orders",
  "_product_tags", "_product_categories", "tags", "promotions", "product_variants", "product_images",
  "products", "brands", "categories", "store_settings",
];

describe.skipIf(!url)("cotización del carrito", () => {
  let db: PrismaClient;
  let ids: Record<"negroM" | "rojoL" | "guantes" | "inactiva", string>;

  beforeAll(() => {
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url! }) });
  });
  afterAll(async () => {
    await db.$disconnect();
  });

  beforeEach(async () => {
    await db.$executeRawUnsafe(`TRUNCATE ${TABLES.map((t) => `"${t}"`).join(", ")} RESTART IDENTITY CASCADE`);
    await db.storeSettings.create({
      data: {
        id: 1,
        shippingCost: "9000",
        freeShippingThreshold: "150000",
        transferDiscountEnabled: true,
        transferDiscountPercent: "10",
        pickupEnabled: true,
        pickupAddress: "Av. Siempreviva 742",
      },
    });
    const promo = await db.promotion.create({ data: { name: "2x1 cascos", type: "BUY_X_PAY_Y", config: { buy: 2, pay: 1 } } });
    const tag = await db.tag.create({ data: { label: "2X1", type: "BADGE", bgColor: "#FF0000", textColor: "#FFFFFF", promotionId: promo.id } });
    const casco = await db.product.create({
      data: {
        name: "Casco RH5",
        slug: "casco-rh5",
        price: "89990",
        tags: { connect: { id: tag.id } },
        images: { create: [{ url: "/uploads/general.webp", sortOrder: 0 }, { url: "/uploads/rojo.webp", color: "Rojo", sortOrder: 1 }] },
        variants: {
          create: [
            { color: "Negro", size: "M", stock: 3 },
            { color: "Rojo", size: "L", stock: 1 },
            { color: "Blanco", size: "S", stock: 5, active: false },
          ],
        },
      },
      include: { variants: { orderBy: { color: "asc" } } },
    });
    const guantes = await db.product.create({
      data: { name: "Guantes", slug: "guantes", price: "15000", variants: { create: [{ size: "L", stock: 5, price: "16000" }] } },
      include: { variants: true },
    });
    ids = { inactiva: casco.variants[0]!.id, negroM: casco.variants[1]!.id, rojoL: casco.variants[2]!.id, guantes: guantes.variants[0]!.id };
  });

  it("2x1 entre colores distintos, con imagen del color", async () => {
    const q = await quoteCart(db, { items: [{ variantId: ids.negroM, quantity: 1 }, { variantId: ids.rojoL, quantity: 1 }], delivery: null, paymentMethod: null }, NOW);
    expect(q.subtotal).toBe(17_998_000);
    expect(q.promotionDiscount).toBe(8_999_000);
    expect(q.lines.reduce((n, l) => n + l.freeUnits, 0)).toBe(1);
    expect(q.lines.find((l) => l.variantId === ids.rojoL)?.image).toBe("/uploads/rojo.webp");
    expect(q.lines.find((l) => l.variantId === ids.negroM)?.image).toBe("/uploads/general.webp");
    expect(q.shippingCost).toBe(0); // sin entrega elegida
    expect(q.missingForFreeShipping).toBe(15_000_000 - 8_999_000);
  });

  it("ajusta cantidades al stock y saca variantes que ya no se venden", async () => {
    const q = await quoteCart(
      db,
      {
        items: [
          { variantId: ids.rojoL, quantity: 4 },
          { variantId: ids.inactiva, quantity: 1 },
          { variantId: "noexiste", quantity: 1 },
          { variantId: ids.guantes, quantity: 2 },
        ],
        delivery: null,
        paymentMethod: null,
      },
      NOW,
    );
    expect(q.adjusted).toEqual([ids.rojoL]);
    expect(q.lines.find((l) => l.variantId === ids.rojoL)).toMatchObject({ quantity: 1, requested: 4, stock: 1 });
    expect(q.removed.map((r) => r.variantId).sort()).toEqual([ids.inactiva, "noexiste"].sort());
    expect(q.removed.find((r) => r.variantId === ids.inactiva)?.name).toBe("Casco RH5 · Blanco · S");
    // precio propio de la variante
    expect(q.lines.find((l) => l.variantId === ids.guantes)?.unitPrice).toBe(1_600_000);
  });

  it("envío a domicilio, retiro y descuento por transferencia", async () => {
    const items = [{ variantId: ids.guantes, quantity: 1 }];
    const home = await quoteCart(db, { items, delivery: "HOME", paymentMethod: "TRANSFER" }, NOW);
    expect(home.shippingCost).toBe(900_000);
    expect(home.paymentDiscount).toBe(160_000);
    expect(home.total).toBe(1_600_000 - 160_000 + 900_000);
    const pickup = await quoteCart(db, { items, delivery: "PICKUP", paymentMethod: "TRANSFER" }, NOW);
    expect(pickup.shippingCost).toBe(0);
    expect(pickup.missingForFreeShipping).toBeNull();
  });
});
