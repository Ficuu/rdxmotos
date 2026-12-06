import { createHmac, randomBytes } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";

/** Cuánto dura una sesión del panel: sin uso durante `idleMs`, o pasado `maxMs` desde el login. */
export interface SessionPolicy {
  idleMs: number;
  maxMs: number;
}

export const DEFAULT_SESSION_POLICY: SessionPolicy = { idleMs: 2 * 60 * 60 * 1000, maxMs: 12 * 60 * 60 * 1000 };

/** Para no escribir en la base en cada pedido: el último uso se actualiza como mucho una vez por minuto. */
const TOUCH_INTERVAL_MS = 60 * 1000;

/** En producción, el prefijo __Host- obliga a Secure, Path=/ y sin Domain. */
export const SESSION_COOKIE = process.env.NODE_ENV === "production" ? "__Host-rdx_session" : "rdx_session";

export function sessionCookieOptions(expires: Date) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    expires,
  };
}

export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

/** La base guarda un HMAC del token: si se filtra la tabla, los tokens no sirven. */
export function hashSessionToken(token: string, secret: string): string {
  return createHmac("sha256", secret).update(token).digest("hex");
}

export interface SessionUser {
  sessionId: string;
  id: string;
  username: string;
  name: string | null;
}

export async function createSession(
  db: PrismaClient,
  adminUserId: string,
  secret: string,
  policy: SessionPolicy = DEFAULT_SESSION_POLICY,
  now = new Date(),
) {
  const token = generateSessionToken();
  const expiresAt = new Date(now.getTime() + policy.maxMs);
  await db.adminSession.create({
    data: { tokenHash: hashSessionToken(token, secret), adminUserId, expiresAt, lastUsedAt: now, createdAt: now },
  });
  // Limpieza oportunista de sesiones vencidas
  await db.adminSession.deleteMany({ where: { expiresAt: { lt: now } } });
  return { token, expiresAt };
}

export async function findSession(
  db: PrismaClient,
  token: string,
  secret: string,
  policy: SessionPolicy = DEFAULT_SESSION_POLICY,
  now = new Date(),
): Promise<SessionUser | null> {
  if (!token || token.length > 100) return null;
  const session = await db.adminSession.findUnique({
    where: { tokenHash: hashSessionToken(token, secret) },
    include: { adminUser: { select: { id: true, username: true, name: true, active: true } } },
  });
  if (!session || !session.adminUser.active) return null;
  const idle = now.getTime() - session.lastUsedAt.getTime();
  if (session.expiresAt <= now || idle >= policy.idleMs) {
    await db.adminSession.deleteMany({ where: { id: session.id } });
    return null;
  }
  if (idle >= TOUCH_INTERVAL_MS) {
    await db.adminSession.updateMany({ where: { id: session.id }, data: { lastUsedAt: now } });
  }
  return { sessionId: session.id, id: session.adminUser.id, username: session.adminUser.username, name: session.adminUser.name };
}

export async function deleteSession(db: PrismaClient, token: string, secret: string): Promise<void> {
  await db.adminSession.deleteMany({ where: { tokenHash: hashSessionToken(token, secret) } });
}
