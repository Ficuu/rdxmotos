import { describe, expect, it } from "vitest";
import { clientIp, SlidingWindowLimiter } from "@/lib/security/rate-limit";

describe("SlidingWindowLimiter", () => {
  it("permite hasta el límite y después bloquea", () => {
    const l = new SlidingWindowLimiter(3, 60_000);
    expect(l.hit("a", 0).allowed).toBe(true);
    expect(l.hit("a", 1).allowed).toBe(true);
    const third = l.hit("a", 2);
    expect(third).toMatchObject({ allowed: true, remaining: 0 });
    const blocked = l.hit("a", 3);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBe(60_000 - 3);
  });

  it("libera intentos a medida que salen de la ventana", () => {
    const l = new SlidingWindowLimiter(2, 1_000);
    l.hit("a", 0);
    l.hit("a", 500);
    expect(l.hit("a", 999).allowed).toBe(false);
    expect(l.hit("a", 1_000).allowed).toBe(true); // el de t=0 ya salió
  });

  it("los intentos bloqueados no extienden el bloqueo", () => {
    const l = new SlidingWindowLimiter(1, 1_000);
    l.hit("a", 0);
    for (let t = 100; t < 1_000; t += 100) expect(l.hit("a", t).allowed).toBe(false);
    expect(l.hit("a", 1_000).allowed).toBe(true);
  });

  it("cuenta cada clave por separado y reset la limpia", () => {
    const l = new SlidingWindowLimiter(1, 1_000);
    expect(l.hit("a", 0).allowed).toBe(true);
    expect(l.hit("b", 0).allowed).toBe(true);
    expect(l.hit("a", 1).allowed).toBe(false);
    l.reset("a");
    expect(l.hit("a", 2).allowed).toBe(true);
  });

  it("check no consume intentos", () => {
    const l = new SlidingWindowLimiter(1, 1_000);
    expect(l.check("a", 0).allowed).toBe(true);
    expect(l.check("a", 0).allowed).toBe(true);
    l.hit("a", 0);
    expect(l.check("a", 1)).toMatchObject({ allowed: false, remaining: 0 });
  });

  it("descarta las claves más viejas al superar el máximo", () => {
    const l = new SlidingWindowLimiter(1, 60_000, 2);
    l.hit("a", 0);
    l.hit("b", 0);
    l.hit("c", 0);
    expect(l.check("a", 1).allowed).toBe(true); // "a" se descartó
    expect(l.check("c", 1).allowed).toBe(false);
  });
});

describe("clientIp", () => {
  it("toma la IP que agregó el proxy propio, no las que manda el cliente", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.7" }), 1)).toBe("203.0.113.7");
    // El cliente agrega una IP falsa adelante: con un proxy propio, cuenta la de la derecha.
    expect(clientIp(new Headers({ "x-forwarded-for": "1.2.3.4, 203.0.113.7" }), 1)).toBe("203.0.113.7");
    // Con una CDN delante de Caddy (dos saltos), la penúltima.
    expect(clientIp(new Headers({ "x-forwarded-for": "1.2.3.4, 203.0.113.7, 198.51.100.9" }), 2)).toBe("203.0.113.7");
    // Más saltos que entradas: la primera disponible.
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.7" }), 3)).toBe("203.0.113.7");
  });
  it("usa X-Real-IP o 'unknown' si no hay cabecera", () => {
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});
