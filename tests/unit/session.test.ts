import { describe, expect, it } from "vitest";
import { verifyPassword, hashPassword } from "@/lib/auth/password";
import { generateSessionToken, hashSessionToken, sessionCookieOptions } from "@/lib/auth/session";

const SECRET = "x".repeat(32);

describe("sesión del panel", () => {
  it("genera tokens aleatorios de 256 bits", () => {
    const a = generateSessionToken();
    const b = generateSessionToken();
    expect(a).not.toBe(b);
    expect(Buffer.from(a, "base64url")).toHaveLength(32);
  });

  it("en la base se guarda un HMAC del token, no el token", () => {
    const token = generateSessionToken();
    const hash = hashSessionToken(token, SECRET);
    expect(hash).not.toContain(token);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashSessionToken(token, SECRET)).toBe(hash);
    expect(hashSessionToken(token, "y".repeat(32))).not.toBe(hash);
  });

  it("la cookie es httpOnly y sameSite lax", () => {
    const opts = sessionCookieOptions(new Date(0));
    expect(opts).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" });
  });
});

describe("contraseñas", () => {
  it("verifica con bcrypt y rechaza una incorrecta", async () => {
    const hash = await hashPassword("una-clave-larga-123");
    expect(hash).toMatch(/^\$2[aby]\$12\$/);
    expect(await verifyPassword("una-clave-larga-123", hash)).toBe(true);
    expect(await verifyPassword("otra-clave-larga-123", hash)).toBe(false);
  });

  it("sin usuario (hash null) responde false", async () => {
    expect(await verifyPassword("cualquier-cosa-123", null)).toBe(false);
  });
});
