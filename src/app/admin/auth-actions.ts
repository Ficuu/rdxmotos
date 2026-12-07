"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fail, fromZodError, ok, type ActionState } from "@/lib/action-state";
import { requireAdmin } from "@/lib/auth/admin";
import { hashPassword, MIN_PASSWORD_LENGTH, verifyPassword } from "@/lib/auth/password";
import { createSession, deleteSession, SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { env, sessionPolicy } from "@/lib/env";
import { clientIp, limiter } from "@/lib/security/rate-limit";

const loginSchema = z.object({
  username: z.string().trim().min(1, "Ingresá el usuario").max(100),
  password: z.string().min(1, "Ingresá la contraseña").max(200),
  next: z.string().optional(),
});

/** Solo se vuelve a rutas internas del panel. */
function safeNext(next: string | undefined): string {
  return next && /^\/admin(\/[\w\-/?=&%.]*)?$/.test(next) && !next.startsWith("/admin/login") ? next : "/admin";
}

function minutes(ms: number): number {
  return Math.max(1, Math.ceil(ms / 60_000));
}

export async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error, "Completá usuario y contraseña.");
  const { username, password, next } = parsed.data;

  const ip = clientIp(await headers());
  const userKey = `${ip}|${username.toLowerCase()}`;
  for (const result of [limiter("login-ip").hit(ip), limiter("login-user").hit(userKey)]) {
    if (!result.allowed) {
      return fail(`Demasiados intentos. Probá de nuevo en ${minutes(result.retryAfterMs)} minutos.`);
    }
  }

  const user = await db().adminUser.findUnique({ where: { username } });
  const valid = await verifyPassword(password, user?.active ? user.passwordHash : null);
  if (!user || !valid) return fail("Usuario o contraseña incorrectos.");

  limiter("login-user").reset(userKey);
  const { token, expiresAt } = await createSession(db(), user.id, env().SESSION_SECRET, sessionPolicy());
  await db().adminUser.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions(expiresAt));
  redirect(safeNext(next));
}

export async function logoutAction(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await deleteSession(db(), token, env().SESSION_SECRET);
  // Con el prefijo __Host- el navegador solo acepta borrarla si se repiten Secure y Path.
  store.set(SESSION_COOKIE, "", { ...sessionCookieOptions(new Date(0)), maxAge: 0 });
  redirect("/admin/login");
}

const passwordSchema = z
  .object({
    current: z.string().min(1, "Ingresá tu contraseña actual").max(200),
    password: z.string().min(MIN_PASSWORD_LENGTH, `Al menos ${MIN_PASSWORD_LENGTH} caracteres`).max(200),
    confirm: z.string().max(200),
  })
  .refine((v) => v.password === v.confirm, { message: "Las contraseñas no coinciden", path: ["confirm"] });

export async function changePasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const parsed = passwordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error);

  const user = await db().adminUser.findUniqueOrThrow({ where: { id: admin.id } });
  if (!(await verifyPassword(parsed.data.current, user.passwordHash))) {
    return fail("La contraseña actual no es correcta.", { fieldErrors: { current: "Incorrecta" } });
  }
  await db().$transaction([
    db().adminUser.update({ where: { id: admin.id }, data: { passwordHash: await hashPassword(parsed.data.password) } }),
    // Cierra las demás sesiones abiertas
    db().adminSession.deleteMany({ where: { adminUserId: admin.id, id: { not: admin.sessionId } } }),
  ]);
  return ok("Contraseña actualizada. Se cerraron las demás sesiones.");
}
