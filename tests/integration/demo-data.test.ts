import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { DemoDataError, loadDemoData, type DemoSummary } from "../../prisma/demo-data";

/** Requiere la base de prueba de DATABASE_URL_TEST con las migraciones aplicadas. Borra sus datos. */
const url = process.env.DATABASE_URL_TEST;

const TABLES = [
  "withdrawal_requests",
  "shipment_events",
  "shipments",
  "payments",
  "order_status_history",
  "order_items",
  "orders",
  "product_variants",
  "product_images",
  "products",
  "tags",
  "promotions",
  "brands",
  "categories",
  "hero_slides",
  "newsletter_subscribers",
  "pages",
  "store_settings",
];

describe.skipIf(!url)("datos de demostración contra PostgreSQL", () => {
  let db: PrismaClient;
  let uploadsDir: string;
  let summary: DemoSummary;
  const now = new Date("2026-12-01T15:00:00Z");

  const truncate = () => db.$executeRawUnsafe(`TRUNCATE ${TABLES.map((t) => `"${t}"`).join(", ")} RESTART IDENTITY CASCADE`);

  beforeAll(async () => {
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url! }) });
    await truncate();
    uploadsDir = await mkdtemp(path.join(tmpdir(), "demo-uploads-"));
    summary = await loadDemoData(db, { uploadsDir, now });
  }, 60_000);

  afterAll(async () => {
    await truncate();
    await db.$disconnect();
    await rm(uploadsDir, { recursive: true, force: true });
  });

  it("carga catálogo, promociones, banners y pedidos", () => {
    expect(summary).toMatchObject({ products: 13, promotions: 3, slides: 2, orders: 8, withdrawals: 1, subscribers: 3 });
    expect(summary.variants).toBeGreaterThan(summary.products);
  });

  it("deja pedidos en cada estado", async () => {
    const byStatus = await db.order.groupBy({ by: ["status"], _count: true });
    const counts = Object.fromEntries(byStatus.map((s) => [s.status, s._count]));
    expect(counts).toEqual({ PENDING_PAYMENT: 2, PAID: 1, PREPARING: 1, SHIPPED: 1, DELIVERED: 2, CANCELLED: 1 });
  });

  it("los totales de cada pedido cierran", async () => {
    const orders = await db.order.findMany({ include: { items: true } });
    for (const o of orders) {
      const expected = o.subtotal.minus(o.promotionDiscount).minus(o.paymentDiscount).plus(o.shippingCost);
      expect(o.total.toString(), `pedido ${o.number}`).toBe(expected.toString());
      expect(o.customerEmail).toMatch(/@example\.com$/);
    }
  });

  it("aplica las promociones de ejemplo", async () => {
    const twoForOne = await db.order.findFirstOrThrow({ where: { items: { some: { quantity: 2 } } } });
    expect(twoForOne.promotionDiscount.toString()).toBe("69990");
    const freeShipping = await db.order.findFirstOrThrow({ where: { deliveryMethod: "BRANCH" } });
    expect(freeShipping.shippingCost.toString()).toBe("0");
  });

  it("guarda las imágenes en la carpeta de uploads", async () => {
    const images = await db.productImage.findMany({ select: { url: true } });
    const slides = await db.heroSlide.findMany({ select: { imageUrl: true, mobileImageUrl: true } });
    const urls = [...images.map((i) => i.url), ...slides.flatMap((s) => [s.imageUrl, s.mobileImageUrl!])];
    expect(urls.length).toBe(summary.images + 4);
    for (const u of urls) {
      expect(u).toMatch(/^\/uploads\/(products|slides)\/demo-[a-z0-9-]+\.webp$/);
      expect(existsSync(path.join(uploadsDir, u.replace(/^\/uploads\//, "")))).toBe(true);
    }
  });

  it("vincula la solicitud de arrepentimiento con su pedido", async () => {
    const request = await db.withdrawalRequest.findFirstOrThrow({ include: { order: true } });
    expect(request.status).toBe("RECEIVED");
    expect(request.order?.status).toBe("DELIVERED");
  });

  it("no se carga sobre una base con datos", async () => {
    await expect(loadDemoData(db, { uploadsDir, now })).rejects.toBeInstanceOf(DemoDataError);
    expect(await db.product.count()).toBe(13);
  });
});
