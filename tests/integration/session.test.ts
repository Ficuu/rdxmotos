import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { createSession, findSession } from "@/lib/auth/session";

/** Requiere la base de prueba de DATABASE_URL_TEST con las migraciones aplicadas. Borra sus datos. */
const url = process.env.DATABASE_URL_TEST;
const SECRET = "s".repeat(32);
const POLICY = { idleMs: 2 * 3_600_000, maxMs: 12 * 3_600_000 };
const T0 = new Date("2026-12-06T10:00:00Z");
const at = (minutes: number) => new Date(T0.getTime() + minutes * 60_000);

describe.skipIf(!url)("vencimiento de la sesión del panel", () => {
  let db: PrismaClient;
  let adminId: string;

  beforeAll(() => {
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url! }) });
  });
  afterAll(async () => {
    await db.$disconnect();
  });
  beforeEach(async () => {
    await db.$executeRawUnsafe(`TRUNCATE "admin_sessions", "admin_users" RESTART IDENTITY CASCADE`);
    adminId = (await db.adminUser.create({ data: { username: "admin", passwordHash: "x" } })).id;
  });

  it("se cierra tras el tiempo sin uso configurado y se borra de la base", async () => {
    const { token } = await createSession(db, adminId, SECRET, POLICY, T0);
    expect(await findSession(db, token, SECRET, POLICY, at(119))).not.toBeNull();
    // El uso del minuto 119 renueva la inactividad: sigue viva 2 h después de ese uso.
    expect(await findSession(db, token, SECRET, POLICY, at(119 + 119))).not.toBeNull();
    expect(await findSession(db, token, SECRET, POLICY, at(238 + 120))).toBeNull();
    expect(await db.adminSession.count()).toBe(0);
  });

  it("se cierra al llegar a la duración máxima aunque se esté usando", async () => {
    const { token, expiresAt } = await createSession(db, adminId, SECRET, POLICY, T0);
    expect(expiresAt).toEqual(at(12 * 60));
    for (let m = 60; m < 12 * 60; m += 60) expect(await findSession(db, token, SECRET, POLICY, at(m))).not.toBeNull();
    expect(await findSession(db, token, SECRET, POLICY, at(12 * 60))).toBeNull();
  });

  it("respeta otra configuración", async () => {
    const short = { idleMs: 10 * 60_000, maxMs: 3_600_000 };
    const { token } = await createSession(db, adminId, SECRET, short, T0);
    expect(await findSession(db, token, SECRET, short, at(9))).not.toBeNull();
    expect(await findSession(db, token, SECRET, short, at(9 + 10))).toBeNull();
  });

  it("no escribe en la base en cada pedido: renueva el último uso como mucho una vez por minuto", async () => {
    const { token } = await createSession(db, adminId, SECRET, POLICY, T0);
    await findSession(db, token, SECRET, POLICY, new Date(T0.getTime() + 30_000));
    expect((await db.adminSession.findFirstOrThrow()).lastUsedAt).toEqual(T0);
    await findSession(db, token, SECRET, POLICY, at(5));
    expect((await db.adminSession.findFirstOrThrow()).lastUsedAt).toEqual(at(5));
  });

  it("un usuario desactivado pierde el acceso", async () => {
    const { token } = await createSession(db, adminId, SECRET, POLICY, T0);
    await db.adminUser.update({ where: { id: adminId }, data: { active: false } });
    expect(await findSession(db, token, SECRET, POLICY, at(1))).toBeNull();
  });
});
