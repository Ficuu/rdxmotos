import "server-only";
import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  APP_URL: z.string().url().default("http://localhost:3000"),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET debe tener al menos 32 caracteres"),
  CORREO_ENV: z.enum(["test", "prod"]).default("test"),
  CORREO_API_KEY: z.string().min(1).optional(),
  CORREO_AGREEMENT: z.string().min(1).optional(),
  UPLOADS_DIR: z.string().default("./uploads"),
  /** Minutos sin uso que cierran la sesión del panel. */
  ADMIN_SESSION_IDLE_MINUTES: z.coerce.number().int().min(5).max(24 * 60).default(120),
  /** Horas desde el login que cierran la sesión del panel, aunque se esté usando. */
  ADMIN_SESSION_MAX_HOURS: z.coerce.number().int().min(1).max(30 * 24).default(12),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

/** Lee y valida las variables de entorno la primera vez que se usan (no durante el build). */
export function env(): Env {
  if (!cached) {
    const parsed = envSchema.safeParse(process.env);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
      throw new Error(`Variables de entorno inválidas: ${issues}`);
    }
    cached = parsed.data;
  }
  return cached;
}

/** Duración de las sesiones del panel según las variables de entorno. */
export function sessionPolicy(): { idleMs: number; maxMs: number } {
  const { ADMIN_SESSION_IDLE_MINUTES, ADMIN_SESSION_MAX_HOURS } = env();
  return { idleMs: ADMIN_SESSION_IDLE_MINUTES * 60_000, maxMs: ADMIN_SESSION_MAX_HOURS * 3_600_000 };
}
