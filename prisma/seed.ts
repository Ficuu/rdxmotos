import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { PRIVACY_TEMPLATE } from "./privacy-template.ts";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

const POLICY_PAGES = [
  { slug: "politicas-de-envio", title: "Políticas de envío" },
  { slug: "politica-de-devolucion", title: "Política de devolución" },
  { slug: "politica-de-privacidad", title: "Política de privacidad" },
  { slug: "terminos-del-servicio", title: "Términos del servicio" },
];

async function main(): Promise<void> {
  // Configuración inicial: solo se crea si no existe, nunca pisa lo cargado desde el panel.
  await db.storeSettings.upsert({
    where: { id: 1 },
    create: { id: 1, storeName: "RDX Motos", unpaidOrderExpiryHours: 48 },
    update: {},
  });

  // Se crean sin publicar: no aparecen en la tienda hasta que el local cargue el texto y las publique.
  for (const page of POLICY_PAGES) {
    await db.page.upsert({
      where: { slug: page.slug },
      create: { ...page, content: "", published: false },
      update: {},
    });
  }

  // La política de privacidad arranca con una plantilla sin publicar. Solo se carga si la página está vacía.
  await db.page.updateMany({
    where: { slug: "politica-de-privacidad", content: "" },
    data: { content: PRIVACY_TEMPLATE, published: false },
  });

  const username = process.env.ADMIN_SEED_USERNAME;
  const password = process.env.ADMIN_SEED_PASSWORD;
  if (username && password) {
    if (password.length < 12) {
      throw new Error("ADMIN_SEED_PASSWORD debe tener al menos 12 caracteres");
    }
    const existing = await db.adminUser.findUnique({ where: { username } });
    if (!existing) {
      await db.adminUser.create({ data: { username, passwordHash: await bcrypt.hash(password, 12) } });
      console.log(`Administrador "${username}" creado.`);
    } else {
      console.log(`El administrador "${username}" ya existe; no se modifica.`);
    }
  } else {
    console.log("Sin ADMIN_SEED_USERNAME/ADMIN_SEED_PASSWORD: no se crea administrador.");
  }
}

main()
  .catch((err: unknown) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
