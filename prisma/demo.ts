/**
 * Carga los datos de demostración en la base de DATABASE_URL y las imágenes en UPLOADS_DIR.
 * Uso: npm run db:demo (o, con Docker, el servicio "demo" del compose de producción).
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { DemoDataError, loadDemoData } from "./demo-data.ts";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const uploadsDir = process.env.UPLOADS_DIR || "./uploads";

loadDemoData(db, { uploadsDir })
  .then((summary) => {
    console.log("Datos de demostración cargados:");
    for (const [key, value] of Object.entries(summary)) console.log(`  ${key}: ${value}`);
    console.log("El administrador del panel se crea con el seed (ADMIN_SEED_USERNAME y ADMIN_SEED_PASSWORD).");
  })
  .catch((err: unknown) => {
    console.error(err instanceof DemoDataError ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
