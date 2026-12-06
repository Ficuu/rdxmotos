import { describe, expect, it } from "vitest";
import { generateWithdrawalCode, WITHDRAWAL_CODE_RE, withdrawalSchema } from "@/lib/withdrawal/withdrawal";

describe("código de arrepentimiento", () => {
  it("tiene el formato esperado y no usa caracteres ambiguos", () => {
    for (let i = 0; i < 500; i++) {
      const code = generateWithdrawalCode();
      expect(code).toMatch(WITHDRAWAL_CODE_RE);
      expect(code.slice(4)).not.toMatch(/[01ILO]/);
    }
  });

  it("no se repite en una muestra", () => {
    const codes = new Set(Array.from({ length: 1000 }, generateWithdrawalCode));
    expect(codes.size).toBe(1000);
  });

  it("rechaza códigos mal formados", () => {
    for (const bad of ["ARR-ABC", "arr-ABCDEFGH", "ARR-ABCDEFG0", "ARR-ABCDEFGHJ", "../ARR-ABCDEFGH"]) {
      expect(bad).not.toMatch(WITHDRAWAL_CODE_RE);
    }
  });
});

describe("formulario de arrepentimiento", () => {
  const base = { name: "Juan Pérez", email: "juan@example.com", phone: "", orderNumber: "", comment: "" };

  it("acepta los datos mínimos y deja vacíos los opcionales", () => {
    const parsed = withdrawalSchema.parse(base);
    expect(parsed).toMatchObject({ name: "Juan Pérez", email: "juan@example.com" });
    expect(parsed.phone).toBeUndefined();
    expect(parsed.orderNumber).toBeUndefined();
    expect(parsed.comment).toBeUndefined();
  });

  it("exige nombre y email válidos", () => {
    const result = withdrawalSchema.safeParse({ ...base, name: "J", email: "no-es-un-email" });
    expect(result.success).toBe(false);
    const fields = result.error!.issues.map((i) => i.path[0]);
    expect(fields).toEqual(expect.arrayContaining(["name", "email"]));
  });

  it("limita el largo del comentario y valida el teléfono", () => {
    expect(withdrawalSchema.safeParse({ ...base, comment: "x".repeat(1001) }).success).toBe(false);
    expect(withdrawalSchema.safeParse({ ...base, phone: "llamame" }).success).toBe(false);
    expect(withdrawalSchema.safeParse({ ...base, phone: "+54 11 5555-1234" }).success).toBe(true);
  });
});
