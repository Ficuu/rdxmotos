import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import pg from "pg";
import sharp from "sharp";

/** Datos fijos de las pruebas. Los ids son estables para poder armar carritos sin pasar por la UI. */
export const IDS = {
  rh5NegroM: "e2evrh5negrom",
  rh5NegroL: "e2evrh5negrol",
  rh5RojoL: "e2evrh5rojol",
  h5BlancoM: "e2evh5blancom",
  guantesL: "e2evguantesl",
  guantesM: "e2evguantesm",
  agotadoM: "e2evagotadom",
  inactivoM: "e2evinactivom",
} as const;

export const ADMIN = { username: "admin", password: "clave-e2e-segura-123" };
export const ADMIN_LOCKOUT = { username: "bloqueo", password: "clave-e2e-segura-456" };

export const UPLOADS_DIR = path.resolve("e2e/.uploads");

const TABLES = [
  "withdrawal_requests", "shipment_events", "shipments", "payments", "order_status_history", "order_items", "orders",
  "_product_tags", "_product_categories", "tags", "promotions", "product_variants", "product_images",
  "products", "brands", "categories", "hero_slides", "pages", "newsletter_subscribers",
  "store_settings", "admin_sessions", "admin_users",
];

let pool: pg.Pool | undefined;
function db(): pg.Pool {
  pool ??= new pg.Pool({ connectionString: process.env.DATABASE_URL_E2E, max: 2 });
  return pool;
}

export async function sql<T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params: unknown[] = []): Promise<T[]> {
  return (await db().query<T>(text, params)).rows;
}

export async function closeDb(): Promise<void> {
  await pool?.end();
  pool = undefined;
}

async function image(name: string, w: number, h: number, bg: string): Promise<string> {
  const dir = path.join(UPLOADS_DIR, "products");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${name}.webp`);
  if (!fs.existsSync(file)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="${bg}"/></svg>`;
    await sharp(Buffer.from(svg)).webp().toFile(file);
  }
  return `/uploads/products/${name}.webp`;
}

let hashes: { admin: string; lockout: string } | undefined;

/** Vacía la base y carga los datos de referencia de las pruebas. */
export async function resetData(): Promise<void> {
  // El TRUNCATE puede chocar con una consulta del servidor que sigue en curso (el proceso de
  // vencimiento de impagos o un pedido de la prueba anterior): PostgreSQL corta uno de los dos
  // con "deadlock detected" y se reintenta.
  for (let attempt = 1; ; attempt++) {
    try {
      return await loadData();
    } catch (error) {
      if ((error as { code?: string }).code !== "40P01" || attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, 200 * attempt));
    }
  }
}

async function loadData(): Promise<void> {
  hashes ??= { admin: await bcrypt.hash(ADMIN.password, 10), lockout: await bcrypt.hash(ADMIN_LOCKOUT.password, 10) };
  const img = {
    negro: await image("e2e-negro", 600, 600, "#222222"),
    rojo: await image("e2e-rojo", 600, 600, "#bb0000"),
    blanco: await image("e2e-blanco", 600, 600, "#999999"),
    slide: await image("e2e-slide", 1920, 720, "#111111"),
  };
  const c = await db().connect();
  try {
    await c.query("BEGIN");
    await c.query(`TRUNCATE ${TABLES.map((t) => `"${t}"`).join(", ")} RESTART IDENTITY CASCADE`);
    await c.query(
      `INSERT INTO store_settings (id, store_name, promo_bar_text, phone, whatsapp, email, city,
        bank_name, bank_cbu, bank_alias, bank_holder, bank_holder_tax_id,
        transfer_discount_enabled, transfer_discount_percent, cash_enabled, cash_discount_enabled, cash_discount_percent,
        pickup_enabled, pickup_address, pickup_hours, pickup_instructions,
        shipping_cost, free_shipping_threshold, unpaid_order_expiry_hours, updated_at)
       VALUES (1, 'RDX Motos', 'Envío gratis desde $150.000', '351 000-0000', '5493510000000', 'tienda@example.com', 'Córdoba',
        'Banco de Prueba', '0000000000000000000001', 'PRUEBA.ALIAS.E2E', 'Titular de Prueba', '20000000001',
        true, 10, true, true, 15,
        true, 'Calle de Prueba 100', 'Lunes a viernes de 9 a 18', 'Traé el número de pedido.',
        9000, 150000, 48, now())`,
    );
    await c.query(
      `INSERT INTO admin_users (id, username, password_hash, active, created_at, updated_at)
       VALUES ('e2eadmin', $1, $2, true, now(), now()), ('e2ebloqueo', $3, $4, true, now(), now())`,
      [ADMIN.username, hashes.admin, ADMIN_LOCKOUT.username, hashes.lockout],
    );
    await c.query(
      `INSERT INTO categories (id, name, slug, parent_id, sort_order, active, updated_at) VALUES
        ('e2ecascos', 'Cascos', 'cascos', NULL, 0, true, now()),
        ('e2eintegrales', 'Integrales', 'integrales', 'e2ecascos', 0, true, now()),
        ('e2erebatibles', 'Rebatibles', 'rebatibles', 'e2ecascos', 1, true, now()),
        ('e2eindumentaria', 'Indumentaria', 'indumentaria', NULL, 1, true, now()),
        ('e2eocultos', 'Categoría oculta', 'oculta', NULL, 2, false, now())`,
    );
    await c.query(`INSERT INTO brands (id, name, slug, active, updated_at) VALUES ('e2els2', 'LS2', 'ls2', true, now()), ('e2ehro', 'Hro', 'hro', true, now())`);
    await c.query(
      `INSERT INTO promotions (id, name, type, config, active, starts_at, ends_at, updated_at) VALUES
        ('e2epromo2x1', '2x1 en cascos', 'BUY_X_PAY_Y', '{"buy":2,"pay":1}', true, NULL, NULL, now()),
        ('e2epromovieja', 'Promo vencida', 'PERCENTAGE', '{"percent":30}', true, '2020-01-01', '2020-01-31', now())`,
    );
    await c.query(
      `INSERT INTO tags (id, label, type, bg_color, text_color, promotion_id, active, sort_order, updated_at) VALUES
        ('e2etag2x1', '2X1', 'BADGE', '#CC0000', '#FFFFFF', 'e2epromo2x1', true, 0, now()),
        ('e2etagpromo', '¡Llevá 2 y pagá 1!', 'PROMO', '#CC0000', '#FFFFFF', 'e2epromo2x1', true, 1, now()),
        ('e2etagvieja', 'VIEJO', 'BADGE', '#000000', '#FFFFFF', 'e2epromovieja', true, 2, now())`,
    );
    const products: [string, string, string, string, number, number | null, string | null, boolean, boolean, string][] = [
      ["e2erh5", "Casco Halcón RH5", "casco-halcon-rh5", "Casco integral con **visor antiempañante**.", 89990, null, "e2els2", true, true, "e2eintegrales"],
      ["e2eh5", "Casco Hro H5", "casco-hro-h5", "Casco rebatible liviano.", 95000, 115000, "e2ehro", true, true, "e2erebatibles"],
      ["e2eguantes", "Guantes Touring", "guantes-touring", "Guantes de cuero con protecciones.", 15000, null, null, true, true, "e2eindumentaria"],
      ["e2eagotado", "Casco Agotado", "casco-agotado", "Sin unidades.", 70000, null, "e2els2", true, false, "e2eintegrales"],
      ["e2einactivo", "Casco Inactivo", "casco-inactivo", "No se vende.", 60000, null, "e2els2", false, false, "e2eintegrales"],
    ];
    for (const [id, name, slug, description, price, compare, brand, active, featured, category] of products) {
      await c.query(
        `INSERT INTO products (id, name, slug, description, price, compare_at_price, brand_id, active, featured, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9, now())`,
        [id, name, slug, description, price, compare, brand, active, featured],
      );
      await c.query(`INSERT INTO "_product_categories" ("A", "B") VALUES ($1, $2)`, [category, id]);
    }
    await c.query(`INSERT INTO "_product_tags" ("A", "B") VALUES ('e2erh5', 'e2etag2x1'), ('e2erh5', 'e2etagpromo'), ('e2eh5', 'e2etagvieja')`);
    await c.query(
      `INSERT INTO product_images (id, product_id, url, alt, color, sort_order) VALUES
        ('e2eirh5a', 'e2erh5', $1, 'Casco Halcón RH5 negro', 'Negro', 0),
        ('e2eirh5b', 'e2erh5', $2, 'Casco Halcón RH5 rojo', 'Rojo', 1),
        ('e2eih5', 'e2eh5', $3, 'Casco Hro H5 blanco', NULL, 0),
        ('e2eiguantes', 'e2eguantes', $1, 'Guantes Touring', NULL, 0),
        ('e2eiagotado', 'e2eagotado', $1, 'Casco Agotado', NULL, 0)`,
      [img.negro, img.rojo, img.blanco],
    );
    await c.query(
      `INSERT INTO product_variants (id, product_id, color, size, stock, price, active, sort_order, updated_at) VALUES
        ($1, 'e2erh5', 'Negro', 'M', 3, NULL, true, 0, now()),
        ($2, 'e2erh5', 'Negro', 'L', 0, NULL, true, 1, now()),
        ($3, 'e2erh5', 'Rojo', 'L', 1, NULL, true, 2, now()),
        ($4, 'e2eh5', 'Blanco', 'M', 5, NULL, true, 0, now()),
        ($5, 'e2eguantes', NULL, 'L', 5, 16000, true, 0, now()),
        ($6, 'e2eguantes', NULL, 'M', 5, NULL, true, 1, now()),
        ($7, 'e2eagotado', NULL, 'M', 0, NULL, true, 0, now()),
        ($8, 'e2einactivo', NULL, 'M', 5, NULL, true, 0, now())`,
      [IDS.rh5NegroM, IDS.rh5NegroL, IDS.rh5RojoL, IDS.h5BlancoM, IDS.guantesL, IDS.guantesM, IDS.agotadoM, IDS.inactivoM],
    );
    await c.query(
      `INSERT INTO hero_slides (id, image_url, alt, link_url, sort_order, active, updated_at) VALUES ('e2eslide', $1, 'Temporada de cascos', '/productos/cascos', 0, true, now())`,
      [img.slide],
    );
    await c.query(
      `INSERT INTO pages (id, slug, title, content, published, updated_at) VALUES
        ('e2epagenvios', 'politicas-de-envio', 'Políticas de envío', '## Envíos\n\nEnviamos por **Correo Argentino**.\n\n[Peligroso](javascript:alert)', true, now()),
        ('e2epagborrador', 'borrador', 'Página en borrador', 'No publicada', false, now())`,
    );
    await c.query("COMMIT");
  } catch (error) {
    await c.query("ROLLBACK");
    throw error;
  } finally {
    c.release();
  }
}
