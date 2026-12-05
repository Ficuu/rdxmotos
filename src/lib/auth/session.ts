import { createHmac, randomBytes } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";

export const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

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

export async function createSession(db: PrismaClient, adminUserId: string, secret: string, now = new Date()) {
  const token = generateSessionToken();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
  await db.adminSession.create({ data: { tokenHash: hashSessionToken(token, secret), adminUserId, expiresAt, createdAt: now } });
  // Limpieza oportunista de sesiones vencidas
  await db.adminSession.deleteMany({ where: { expiresAt: { lt: now } } });
  return { token, expiresAt };
}

export async function findSession(db: PrismaClient, token: string, secret: string, now = new Date()): Promise<SessionUser | null> {
  if (!token || token.length > 100) return null;
  const session = await db.adminSession.findUnique({
    where: { tokenHash: hashSessionToken(token, secret) },
    include: { adminUser: { select: { id: true, username: true, name: true, active: true } } },
  });
  if (!session || session.expiresAt <= now || !session.adminUser.active) return null;
  return { sessionId: session.id, id: session.adminUser.id, username: session.adminUser.username, name: session.adminUser.name };
}

export async function deleteSession(db: PrismaClient, token: string, secret: string): Promise<void> {
  await db.adminSession.deleteMany({ where: { tokenHash: hashSessionToken(token, secret) } });
}
