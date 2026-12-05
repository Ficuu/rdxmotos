import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { createOrder } from "@/lib/orders/create-order";
import { dispatchManually } from "@/lib/orders/dispatch";
import { OrderError } from "@/lib/orders/errors";
import { cancelExpiredOrders } from "@/lib/orders/expire";
import { InvalidTransitionError } from "@/lib/orders/state-machine";
import { collectCashAndDeliver, confirmPayment, transitionOrder } from "@/lib/orders/transition";
import type { CheckoutInput } from "@/lib/validation/checkout";

/**
 * Requiere una base PostgreSQL de prueba con las migraciones aplicadas:
 *   DATABASE_URL_TEST=postgresql://... npx prisma migrate deploy (con DATABASE_URL apuntando a ella)
 * Borra todos los datos de esa base en cada test.
 */
const url = process.env.DATABASE_URL_TEST;
const NOW = new Date("2026-12-05T12:00:00Z");

const TABLES = [
  "shipment_events", "shipments", "payments", "order_status_history", "order_items", "orders",
  "_product_tags", "_product_categories", "tags", "promotions", "product_variants", "product_images",
  "products", "brands", "categories", "store_settings", "admin_sessions", "admin_users",
];

describe.skipIf(!url)("pedidos contra PostgreSQL", () => {
  let db: PrismaClient;
  let variants: Record<"negroM" | "rojoL" | "unico", string>;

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
        freeShippingThreshold: "300000",
        transferDiscountEnabled: true,
        transferDiscountPercent: "10",
        cashEnabled: true,
        cashDiscountEnabled: true,
        cashDiscountPercent: "15",
        pickupEnabled: true,
        pickupAddress: "Av. Siempreviva 742",
        unpaidOrderExpiryHours: 48,
      },
    });
    const promo = await db.promotion.create({ data: { name: "2x1 cascos", type: "BUY_X_PAY_Y", config: { buy: 2, pay: 1 } } });
    const tag = await db.tag.create({
      data: { label: "2X1", type: "BADGE", bgColor: "#FF0000", textColor: "#FFFFFF", promotionId: promo.id },
    });
    const casco = await db.product.create({
      data: {
        name: "Casco RH5",
        slug: "casco-rh5",
        price: "89990",
        tags: { connect: { id: tag.id } },
        variants: {
          create: [
            { color: "Negro", size: "M", stock: 3 },
            { color: "Rojo", size: "L", stock: 1 },
          ],
        },
      },
      include: { variants: { orderBy: { color: "asc" } } },
    });
    const guantes = await db.product.create({
      data: { name: "Guantes", slug: "guantes", price: "15000", variants: { create: [{ size: "L", stock: 5, price: "16000" }] } },
      include: { variants: true },
    });
    variants = { negroM: casco.variants[0]!.id, rojoL: casco.variants[1]!.id, unico: guantes.variants[0]!.id };
  });

  const checkout = (overrides: Partial<CheckoutInput> = {}): CheckoutInput => ({
    customer: { name: "Comprador de prueba", email: "Comprador@Example.com", phone: "11 5555-5555", dni: undefined },
    delivery: { method: "PICKUP" },
    paymentMethod: "TRANSFER",
    items: [
      { variantId: variants.negroM, quantity: 1 },
      { variantId: variants.rojoL, quantity: 1 },
    ],
    customerNotes: undefined,
    ...overrides,
  });

  const stockOf = async (id: string) => (await db.productVariant.findUniqueOrThrow({ where: { id } })).stock;

  describe("crear pedido", () => {
    it("2x1 con dos colores y talles, retiro y transferencia: totales, número, vencimiento e historial", async () => {
      const created = await createOrder(db, checkout(), { now: NOW });
      const order = await db.order.findUniqueOrThrow({
        where: { id: created.id },
        include: { items: { orderBy: { color: "asc" } }, statusHistory: true },
      });

      expect(created.number).toBe(1);
      expect(created.publicToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(order.status).toBe("PENDING_PAYMENT");
      expect(order.customerEmail).toBe("comprador@example.com");
      expect(order.subtotal.toString()).toBe("179980");
      expect(order.promotionDiscount.toString()).toBe("89990");
      expect(order.paymentDiscountPercent.toString()).toBe("10");
      expect(order.paymentDiscount.toString()).toBe("8999");
      expect(order.shippingCost.toString()).toBe("0");
      expect(order.total.toString()).toBe("80991");
      expect(order.appliedPromotions).toEqual([expect.objectContaining({ name: "2x1 cascos", amount: "89990.00" })]);
      expect(order.items.map((i) => [i.color, i.size, i.lineTotal.toString()])).toEqual([
        ["Negro", "M", "89990"],
        ["Rojo", "L", "0"],
      ]);
      expect(order.expiresAt).toEqual(new Date(NOW.getTime() + 48 * 3_600_000));
      expect(order.statusHistory).toHaveLength(1);
      // El stock no se toca al crear el pedido
      expect(await stockOf(variants.rojoL)).toBe(1);
    });

    it("envío a domicilio: cobra el envío y usa el precio propio de la variante", async () => {
      const created = await createOrder(
        db,
        checkout({
          delivery: { method: "HOME", street: "Calle", streetNumber: "123", city: "La Plata", provinceCode: "B", postalCode: "1900", floor: undefined, apartment: undefined },
          items: [{ variantId: variants.unico, quantity: 2 }],
        }),
        { now: NOW },
      );
      const order = await db.order.findUniqueOrThrow({ where: { id: created.id } });
      expect(order.subtotal.toString()).toBe("32000");
      expect(order.shippingCost.toString()).toBe("9000");
      expect(order.total.toString()).toBe("37800"); // 32000 − 10 % + 9000
      expect(order.city).toBe("La Plata");
    });

    it("une líneas repetidas de la misma variante", async () => {
      const created = await createOrder(
        db,
        checkout({ items: [{ variantId: variants.negroM, quantity: 1 }, { variantId: variants.negroM, quantity: 1 }] }),
        { now: NOW },
      );
      const items = await db.orderItem.findMany({ where: { orderId: created.id } });
      expect(items).toHaveLength(1);
      expect(items[0]!.quantity).toBe(2);
    });

    it("sucursal: guarda una copia de los datos de la sucursal", async () => {
      const created = await createOrder(db, checkout({ delivery: { method: "BRANCH", provinceCode: "C", agencyId: "AG1" } }), {
        now: NOW,
        resolveAgency: async (id) => (id === "AG1" ? { id, name: "Sucursal Centro", address: "Calle 1" } : null),
      });
      const order = await db.order.findUniqueOrThrow({ where: { id: created.id } });
      expect([order.agencyId, order.agencyName, order.provinceCode]).toEqual(["AG1", "Sucursal Centro", "C"]);
    });

    it("rechaza pedidos inválidos sin crear nada", async () => {
      const cases: [Partial<CheckoutInput>, string][] = [
        [{ items: [{ variantId: variants.rojoL, quantity: 2 }] }, "INSUFFICIENT_STOCK"],
        [{ items: [{ variantId: "no-existe", quantity: 1 }] }, "UNAVAILABLE"],
        [
          {
            paymentMethod: "CASH",
            delivery: { method: "HOME", street: "C", streetNumber: "1", city: "X", provinceCode: "B", postalCode: "1900", floor: undefined, apartment: undefined },
          },
          "PAYMENT_NOT_AVAILABLE",
        ],
        [{ delivery: { method: "BRANCH", provinceCode: "C", agencyId: "X" } }, "AGENCY_NOT_FOUND"],
      ];
      for (const [overrides, code] of cases) {
        await expect(createOrder(db, checkout(overrides), { now: NOW })).rejects.toMatchObject({ code });
      }

      await db.storeSettings.update({ where: { id: 1 }, data: { cashEnabled: false } });
      await expect(createOrder(db, checkout({ paymentMethod: "CASH" }), { now: NOW })).rejects.toMatchObject({
        code: "PAYMENT_NOT_AVAILABLE",
      });
      await db.storeSettings.update({ where: { id: 1 }, data: { pickupEnabled: false } });
      await expect(createOrder(db, checkout(), { now: NOW })).rejects.toMatchObject({ code: "DELIVERY_NOT_AVAILABLE" });

      await db.product.update({ where: { slug: "guantes" }, data: { active: false } });
      await db.storeSettings.update({ where: { id: 1 }, data: { pickupEnabled: true } });
      await expect(createOrder(db, checkout({ items: [{ variantId: variants.unico, quantity: 1 }] }), { now: NOW })).rejects.toMatchObject({
        code: "UNAVAILABLE",
      });

      expect(await db.order.count()).toBe(0);
    });
  });

  describe("pago, stock y estados", () => {
    it("confirmar el pago descuenta el stock y registra el pago", async () => {
      const { id } = await createOrder(db, checkout(), { now: NOW });
      await confirmPayment(db, id, { reference: "OP-1" }, { adminUserId: null, now: NOW });

      const order = await db.order.findUniqueOrThrow({ where: { id }, include: { payments: true, statusHistory: true } });
      expect(order.status).toBe("PAID");
      expect(order.paidAt).toEqual(NOW);
      expect(order.payments).toEqual([expect.objectContaining({ method: "TRANSFER", reference: "OP-1" })]);
      expect(order.payments[0]!.amount.toString()).toBe("80991");
      expect(order.statusHistory.map((h) => h.toStatus)).toEqual(["PENDING_PAYMENT", "PAID"]);
      expect(await stockOf(variants.negroM)).toBe(2);
      expect(await stockOf(variants.rojoL)).toBe(0);
    });

    it("si el stock ya no alcanza, el pago se rechaza y nada cambia", async () => {
      const first = await createOrder(db, checkout({ items: [{ variantId: variants.rojoL, quantity: 1 }] }), { now: NOW });
      const second = await createOrder(db, checkout({ items: [{ variantId: variants.rojoL, quantity: 1 }] }), { now: NOW });
      await confirmPayment(db, first.id, {}, { now: NOW });

      const err = await confirmPayment(db, second.id, {}, { now: NOW }).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(OrderError);
      expect(err).toMatchObject({ code: "INSUFFICIENT_STOCK", details: ["Casco RH5 · Rojo · L"] });

      const after = await db.order.findUniqueOrThrow({ where: { id: second.id }, include: { payments: true } });
      expect(after.status).toBe("PENDING_PAYMENT");
      expect(after.payments).toHaveLength(0);
      expect(await stockOf(variants.rojoL)).toBe(0);
    });

    it("dos pagos en paralelo por la última unidad: solo uno se confirma", async () => {
      const a = await createOrder(db, checkout({ items: [{ variantId: variants.rojoL, quantity: 1 }] }), { now: NOW });
      const b = await createOrder(db, checkout({ items: [{ variantId: variants.rojoL, quantity: 1 }] }), { now: NOW });
      const results = await Promise.allSettled([confirmPayment(db, a.id), confirmPayment(db, b.id)]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(await stockOf(variants.rojoL)).toBe(0);
      expect(await db.order.count({ where: { status: "PAID" } })).toBe(1);
    });

    it("cancelar un pedido pagado repone el stock", async () => {
      const { id } = await createOrder(db, checkout(), { now: NOW });
      await confirmPayment(db, id);
      await transitionOrder(db, id, "PREPARING");
      await transitionOrder(db, id, "CANCELLED", { note: "Pidió la baja" });
      expect(await stockOf(variants.negroM)).toBe(3);
      expect(await stockOf(variants.rojoL)).toBe(1);
      const order = await db.order.findUniqueOrThrow({ where: { id } });
      expect(order.status).toBe("CANCELLED");
      expect(order.cancelledAt).not.toBeNull();
    });

    it("rechaza transiciones inválidas sin registrar historial", async () => {
      const { id } = await createOrder(db, checkout(), { now: NOW });
      await expect(transitionOrder(db, id, "SHIPPED")).rejects.toBeInstanceOf(InvalidTransitionError);
      await confirmPayment(db, id);
      await transitionOrder(db, id, "PREPARING");
      // Retiro en el local: nunca pasa por SHIPPED
      await expect(transitionOrder(db, id, "SHIPPED")).rejects.toBeInstanceOf(InvalidTransitionError);
      await transitionOrder(db, id, "DELIVERED");
      expect(await db.orderStatusHistory.count({ where: { orderId: id } })).toBe(4);
    });

    it("efectivo con retiro: cobro y entrega en el mismo momento", async () => {
      const { id } = await createOrder(db, checkout({ paymentMethod: "CASH" }), { now: NOW });
      const pending = await db.order.findUniqueOrThrow({ where: { id } });
      expect(pending.paymentDiscount.toString()).toBe("13498.5"); // 15 % de 89.990
      await collectCashAndDeliver(db, id, {}, { now: NOW });

      const order = await db.order.findUniqueOrThrow({ where: { id }, include: { payments: true, statusHistory: { orderBy: { createdAt: "asc" } } } });
      expect(order.status).toBe("DELIVERED");
      expect(order.payments).toEqual([expect.objectContaining({ method: "CASH" })]);
      expect(order.statusHistory.map((h) => h.toStatus)).toEqual(["PENDING_PAYMENT", "PAID", "DELIVERED"]);
      expect(await stockOf(variants.rojoL)).toBe(0);
    });
  });

  describe("despacho manual", () => {
    const home = () =>
      checkout({
        delivery: { method: "HOME", street: "Calle", streetNumber: "123", city: "La Plata", provinceCode: "B", postalCode: "1900", floor: undefined, apartment: undefined },
        items: [{ variantId: variants.unico, quantity: 1 }],
      });

    it("crea el envío y pasa a despachado en una sola operación", async () => {
      const { id } = await createOrder(db, home(), { now: NOW });
      await confirmPayment(db, id);
      await transitionOrder(db, id, "PREPARING");
      await dispatchManually(db, id, "TN123456789AR");
      const order = await db.order.findUniqueOrThrow({ where: { id }, include: { shipment: true, statusHistory: { orderBy: { createdAt: "asc" } } } });
      expect(order.status).toBe("SHIPPED");
      expect(order.shipment).toMatchObject({ trackingNumber: "TN123456789AR", createdViaApi: false, status: "CREATED" });
      expect(order.statusHistory.at(-1)?.note).toMatch(/TN123456789AR/);
    });

    it("no despacha si el pedido no está en preparación, es retiro o el seguimiento ya se usó", async () => {
      const unpaid = await createOrder(db, home(), { now: NOW });
      await expect(dispatchManually(db, unpaid.id, "TN000000001AR")).rejects.toBeInstanceOf(InvalidTransitionError);
      expect(await db.shipment.count()).toBe(0);

      const pickup = await createOrder(db, checkout(), { now: NOW });
      await expect(dispatchManually(db, pickup.id, "TN000000002AR")).rejects.toMatchObject({ code: "INVALID_INPUT" });

      const a = await createOrder(db, home(), { now: NOW });
      const b = await createOrder(db, home(), { now: NOW });
      for (const o of [a, b]) {
        await confirmPayment(db, o.id);
        await transitionOrder(db, o.id, "PREPARING");
      }
      await dispatchManually(db, a.id, "TN000000003AR");
      await expect(dispatchManually(db, b.id, "TN000000003AR")).rejects.toMatchObject({ code: "INVALID_INPUT" });
      expect((await db.order.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("PREPARING");
    });
  });

  describe("vencimiento", () => {
    it("cancela los impagos vencidos (48 h) y respeta los pagados y los recientes", async () => {
      const old = await createOrder(db, checkout({ items: [{ variantId: variants.negroM, quantity: 1 }] }), {
        now: new Date(NOW.getTime() - 49 * 3_600_000),
      });
      const recent = await createOrder(db, checkout({ items: [{ variantId: variants.negroM, quantity: 1 }] }), {
        now: new Date(NOW.getTime() - 47 * 3_600_000),
      });
      const paid = await createOrder(db, checkout({ items: [{ variantId: variants.negroM, quantity: 1 }] }), {
        now: new Date(NOW.getTime() - 72 * 3_600_000),
      });
      await confirmPayment(db, paid.id);

      expect(await cancelExpiredOrders(db, NOW)).toBe(1);
      const statuses = await db.order.findMany({ select: { id: true, status: true } });
      const byId = Object.fromEntries(statuses.map((s) => [s.id, s.status]));
      expect(byId[old.id]).toBe("CANCELLED");
      expect(byId[recent.id]).toBe("PENDING_PAYMENT");
      expect(byId[paid.id]).toBe("PAID");

      const history = await db.orderStatusHistory.findFirstOrThrow({ where: { orderId: old.id, toStatus: "CANCELLED" } });
      expect(history.adminUserId).toBeNull();
      expect(history.note).toMatch(/falta de pago/);
      // Un pedido impago cancelado no repone stock porque nunca lo descontó
      expect(await stockOf(variants.negroM)).toBe(2);
    });

    it("sin plazo configurado no vence", async () => {
      await db.storeSettings.update({ where: { id: 1 }, data: { unpaidOrderExpiryHours: null } });
      const { id } = await createOrder(db, checkout(), { now: new Date(NOW.getTime() - 1000 * 3_600_000) });
      expect((await db.order.findUniqueOrThrow({ where: { id } })).expiresAt).toBeNull();
      expect(await cancelExpiredOrders(db, NOW)).toBe(0);
    });
  });
});
