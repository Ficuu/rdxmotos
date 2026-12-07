/**
 * Importa el catálogo desde la planilla de productos exportada en Tiendanube.
 *
 *   npm run catalog:import -- <planilla.csv> [--imagenes <carpeta>] [--stock-sin-limite <n>] [--aplicar]
 *
 * Sin --aplicar solo simula y muestra el reporte: no cambia la base ni guarda fotos.
 * Con Docker: ver el servicio "importar" del compose de producción.
 */
import "dotenv/config";
import { readFile } from "node:fs/promises";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";
import { importCatalog, type ImportSummary } from "../src/lib/catalog-import/apply.ts";
import { decodeCsv, parseCsv } from "../src/lib/catalog-import/csv.ts";
import { CatalogFormatError, parseTiendanubeCatalog, type ImportWarning } from "../src/lib/catalog-import/tiendanube.ts";

const USAGE = "Uso: npm run catalog:import -- <planilla.csv> [--imagenes <carpeta>] [--stock-sin-limite <n>] [--aplicar]";

type Args = { file: string; imagesDir?: string; unlimitedStock: number; apply: boolean };

function parseArgs(argv: string[]): Args {
  const args: Partial<Args> = { unlimitedStock: 0, apply: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === "--aplicar") args.apply = true;
    else if (arg === "--imagenes") args.imagesDir = argv[++i];
    else if (arg === "--stock-sin-limite") {
      const n = Number(argv[++i]);
      if (!Number.isInteger(n) || n < 0 || n > 100_000) throw new CatalogFormatError("--stock-sin-limite tiene que ser un número entero de 0 a 100000.");
      args.unlimitedStock = n;
    } else if (!arg.startsWith("--") && !args.file) args.file = arg;
    else throw new CatalogFormatError(`Opción desconocida: ${arg}\n${USAGE}`);
  }
  if (!args.file) throw new CatalogFormatError(USAGE);
  if (args.imagesDir === undefined && argv.includes("--imagenes")) throw new CatalogFormatError("Falta la carpeta después de --imagenes.");
  return args as Args;
}

function printWarnings(warnings: ImportWarning[]) {
  if (!warnings.length) return;
  console.log(`\nAvisos (${warnings.length}):`);
  for (const w of warnings) {
    const where = [w.row ? `fila ${w.row}` : null, w.slug].filter(Boolean).join(", ");
    console.log(`  - ${where ? `[${where}] ` : ""}${w.message}`);
  }
}

function printSummary(s: ImportSummary, total: number) {
  console.log(s.applied ? "\nCatálogo importado." : "\nSimulación: no se cambió nada. Para cargarlo, volvé a correrlo con --aplicar.");
  console.log(`  Productos en la planilla: ${total}`);
  console.log(`  Productos nuevos: ${s.productsCreated} · actualizados: ${s.productsUpdated}`);
  console.log(`  Variantes nuevas: ${s.variantsCreated} · actualizadas: ${s.variantsUpdated} · desactivadas: ${s.variantsDeactivated}`);
  console.log(`  Categorías nuevas: ${s.categoriesCreated.length ? s.categoriesCreated.join(", ") : "ninguna"}`);
  console.log(`  Marcas nuevas: ${s.brandsCreated.length ? s.brandsCreated.join(", ") : "ninguna"}`);
  console.log(`  Fotos ${s.applied ? "cargadas" : "a cargar"}: ${s.imagesAdded}`);
  if (s.withoutImages.length) console.log(`  Visibles en la tienda y sin fotos (${s.withoutImages.length}): ${s.withoutImages.join(", ")}`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const bytes = await readFile(args.file).catch(() => {
    throw new CatalogFormatError(`No se pudo leer el archivo ${args.file}.`);
  });
  const { products, warnings } = parseTiendanubeCatalog(parseCsv(decodeCsv(bytes)), { unlimitedStock: args.unlimitedStock });
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
  try {
    const summary = await importCatalog(db, products, {
      apply: args.apply,
      uploadsDir: process.env.UPLOADS_DIR || "./uploads",
      imagesDir: args.imagesDir,
    });
    printWarnings([...warnings, ...summary.warnings]);
    printSummary(summary, products.length);
  } finally {
    await db.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof CatalogFormatError ? err.message : err);
  process.exitCode = 1;
});
