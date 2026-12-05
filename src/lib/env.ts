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
