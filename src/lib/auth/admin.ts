import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/db";
import { env, sessionPolicy } from "@/lib/env";
import { findSession, SESSION_COOKIE, type SessionUser } from "@/lib/auth/session";

/** Administrador de la sesión actual, o null. Se resuelve una vez por request. */
export const getAdmin = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return findSession(db(), token, env().SESSION_SECRET, sessionPolicy());
});

/** Para páginas y server actions del panel: sin sesión válida, redirige al login. */
export async function requireAdmin(): Promise<SessionUser> {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}
