export interface LimitResult {
  allowed: boolean;
  remaining: number;
  /** Milisegundos hasta que se libere un intento (0 si está permitido). */
  retryAfterMs: number;
}

/**
 * Límite de intentos por ventana deslizante, en memoria. Sirve para una sola instancia de la app;
 * si se escala a varias, reemplazar por una implementación en Postgres o Redis con la misma interfaz.
 */
export class SlidingWindowLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    readonly limit: number,
    readonly windowMs: number,
    private readonly maxKeys = 10_000,
  ) {}

  /** Registra un intento y dice si está permitido. */
  hit(key: string, now: number = Date.now()): LimitResult {
    const recent = this.recent(key, now);
    if (recent.length >= this.limit) {
      return { allowed: false, remaining: 0, retryAfterMs: recent[0]! + this.windowMs - now };
    }
    recent.push(now);
    this.hits.set(key, recent);
    this.evictIfNeeded();
    return { allowed: true, remaining: this.limit - recent.length, retryAfterMs: 0 };
  }

  /** Consulta sin registrar un intento. */
  check(key: string, now: number = Date.now()): LimitResult {
    const recent = this.recent(key, now);
    const allowed = recent.length < this.limit;
    return { allowed, remaining: Math.max(this.limit - recent.length, 0), retryAfterMs: allowed ? 0 : recent[0]! + this.windowMs - now };
  }

  reset(key: string): void {
    this.hits.delete(key);
  }

  private recent(key: string, now: number): number[] {
    const list = this.hits.get(key) ?? [];
    const fresh = list.filter((t) => now - t < this.windowMs);
    if (fresh.length) this.hits.set(key, fresh);
    else this.hits.delete(key);
    return fresh;
  }

  private evictIfNeeded(): void {
    // Map conserva el orden de inserción: se descartan las claves más viejas.
    while (this.hits.size > this.maxKeys) {
      const oldest = this.hits.keys().next().value;
      if (oldest === undefined) break;
      this.hits.delete(oldest);
    }
  }
}

/** IP del cliente. La app solo es accesible a través de Caddy, que agrega X-Forwarded-For. */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim();
  return headers.get("x-real-ip") ?? "unknown";
}

const globalLimiters = globalThis as unknown as { __rdxLimiters?: Record<string, SlidingWindowLimiter> };

/** Limitadores compartidos por toda la app (sobreviven a la recarga en caliente). */
export type LimiterName = "login-user" | "login-ip" | "checkout-ip" | "tracking-ip" | "quote-ip" | "newsletter-ip" | "withdrawal-ip";

export function limiter(name: LimiterName): SlidingWindowLimiter {
  const store = (globalLimiters.__rdxLimiters ??= {});
  const config = {
    "login-user": [5, 15 * 60_000],
    "login-ip": [20, 15 * 60_000],
    "checkout-ip": [10, 10 * 60_000],
    "tracking-ip": [30, 5 * 60_000],
    "quote-ip": [300, 5 * 60_000],
    "newsletter-ip": [5, 10 * 60_000],
    "withdrawal-ip": [5, 10 * 60_000],
  } as const;
  const [limit, windowMs] = config[name];
  return (store[name] ??= new SlidingWindowLimiter(limit, windowMs));
}
