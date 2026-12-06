import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { createWithdrawalRequest, type WithdrawalInput } from "@/lib/withdrawal/withdrawal";

/** Requiere la base de prueba de DATABASE_URL_TEST con las migraciones aplicadas. Borra sus datos. */
const url = process.env.DATABASE_URL_TEST;

describe.skipIf(!url)("solicitudes de arrepentimiento contra PostgreSQL", () => {
  let db: PrismaClient;
  let orderNumber: number;
  let orderId: string;

  beforeAll(() => {
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url! }) });
  });
  afterAll(async () => {
    await db.$disconnect();
  });

  beforeEach(async () => {
    await db.$executeRawUnsafe(`TRUNCATE "withdrawal_requests", "orders" RESTART IDENTITY CASCADE`);
    const order = await db.order.create({
      data: {
        publicToken: "token-de-prueba",
        customerName: "Ana Gómez",
        customerEmail: "Ana.Gomez@Example.com",
        customerPhone: "1155551234",
        deliveryMethod: "PICKUP",
        paymentMethod: "CASH",
        subtotal: "100000",
        total: "100000",
      },
    });
    orderNumber = order.number;
    orderId = order.id;
  });

  const input: WithdrawalInput = { name: "Ana Gómez", email: "ana.gomez@example.com", phone: undefined, orderNumber: undefined, comment: undefined };

  it("vincula el pedido cuando coinciden número y email, sin importar mayúsculas", async () => {
    const result = await createWithdrawalRequest(db, { ...input, orderNumber: `RDX-${String(orderNumber).padStart(6, "0")}` });
    expect(result.orderId).toBe(orderId);
    const saved = await db.withdrawalRequest.findUniqueOrThrow({ where: { code: result.code } });
    expect(saved).toMatchObject({ orderId, status: "RECEIVED", customerName: "Ana Gómez" });
  });

  it("registra la solicitud sin vincular si el email no coincide", async () => {
    const result = await createWithdrawalRequest(db, { ...input, email: "otra@example.com", orderNumber: String(orderNumber) });
    expect(result.orderId).toBeNull();
    const saved = await db.withdrawalRequest.findUniqueOrThrow({ where: { code: result.code } });
    expect(saved.orderNumberInput).toBe(String(orderNumber));
  });

  it("registra la solicitud aunque no se indique pedido", async () => {
    const result = await createWithdrawalRequest(db, input);
    expect(result.orderId).toBeNull();
    expect(await db.withdrawalRequest.count()).toBe(1);
  });

  it("conserva la solicitud si se borra el pedido", async () => {
    const { code } = await createWithdrawalRequest(db, { ...input, orderNumber: String(orderNumber) });
    await db.order.delete({ where: { id: orderId } });
    const saved = await db.withdrawalRequest.findUniqueOrThrow({ where: { code } });
    expect(saved.orderId).toBeNull();
  });
});
