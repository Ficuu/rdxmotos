import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, generateNonce, NON_PAGE_CSP } from "@/lib/security/csp";

const directives = (csp: string) => Object.fromEntries(csp.split("; ").map((d) => [d.split(" ")[0], d.split(" ").slice(1)]));

describe("content security policy", () => {
  it("los scripts solo corren con el nonce: sin unsafe-inline ni unsafe-eval en producción", () => {
    const d = directives(contentSecurityPolicy("abc123"));
    expect(d["script-src"]).toEqual(["'self'", "'nonce-abc123'", "'strict-dynamic'"]);
    expect(d["style-src"]).toEqual(["'self'", "'nonce-abc123'"]);
    expect(d["frame-ancestors"]).toEqual(["'none'"]);
    expect(d["object-src"]).toEqual(["'none'"]);
    expect(contentSecurityPolicy("abc123")).not.toMatch(/unsafe-eval|script-src[^;]*unsafe-inline|https?:/);
  });

  it("en desarrollo agrega unsafe-eval, que React usa para los errores", () => {
    expect(directives(contentSecurityPolicy("n", true))["script-src"]).toContain("'unsafe-eval'");
  });

  it("el nonce es aleatorio, de 128 bits y apto para la cabecera", () => {
    const a = generateNonce();
    expect(a).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(generateNonce()).not.toBe(a);
  });

  it("lo que no es página no carga nada", () => {
    expect(NON_PAGE_CSP).toContain("default-src 'none'");
  });
});
