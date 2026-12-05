import type { Prisma } from "@/generated/prisma/client";
import { toCents } from "@/lib/money";
import type { PricingPromotion, PricingSettings } from "@/lib/pricing/cart-totals";
import { parsePromotionRule } from "@/lib/pricing/promotion-config";

type Db = Prisma.TransactionClient;

export type StoreSettingsRow = Prisma.StoreSettingsGetPayload<object>;

/** Configuración vigente; si todavía no se cargó, valores neutros. */
export async function loadSettings(db: Db): Promise<StoreSettingsRow | null> {
  return db.storeSettings.findUnique({ where: { id: 1 } });
}

export function toPricingSettings(s: StoreSettingsRow | null): PricingSettings {
  if (!s) return { shippingCost: 0, freeShippingThreshold: null, paymentDiscountPercent: { TRANSFER: null, CASH: null } };
  return {
    shippingCost: toCents(s.shippingCost),
    freeShippingThreshold: s.freeShippingThreshold === null ? null : toCents(s.freeShippingThreshold),
    paymentDiscountPercent: {
      TRANSFER: s.transferDiscountEnabled ? Number(s.transferDiscountPercent) : null,
      CASH: s.cashEnabled && s.cashDiscountEnabled ? Number(s.cashDiscountPercent) : null,
    },
  };
}

/** Promociones activas y vigentes. Una configuración inválida se ignora y se informa en el log. */
export async function loadActivePromotions(db: Db, now: Date): Promise<PricingPromotion[]> {
  const rows = await db.promotion.findMany({
    where: {
      active: true,
      OR: [{ startsAt: null }, { startsAt: { lte: now } }],
      AND: [{ OR: [{ endsAt: null }, { endsAt: { gte: now } }] }],
    },
    orderBy: { createdAt: "asc" },
  });
  const promotions: PricingPromotion[] = [];
  for (const row of rows) {
    try {
      promotions.push({
        id: row.id,
        name: row.name,
        rule: parsePromotionRule(row.type, row.config),
        startsAt: row.startsAt,
        endsAt: row.endsAt,
      });
    } catch {
      console.error(`Promoción ${row.id} con configuración inválida: se ignora`);
    }
  }
  return promotions;
}

const variantWithProduct = {
  include: { product: { include: { tags: { where: { active: true }, select: { promotionId: true } } } } },
} as const;

export type VariantWithProduct = Prisma.ProductVariantGetPayload<typeof variantWithProduct>;

export async function loadVariants(db: Db, ids: readonly string[]): Promise<Map<string, VariantWithProduct>> {
  const rows = await db.productVariant.findMany({ where: { id: { in: [...ids] } }, ...variantWithProduct });
  return new Map(rows.map((v) => [v.id, v]));
}

/** Precio efectivo de una unidad: el de la variante o, si no tiene, el del producto. */
export function unitPriceOf(v: VariantWithProduct): number {
  return toCents(v.price ?? v.product.price);
}

export function promotionIdsOf(v: VariantWithProduct): string[] {
  return v.product.tags.flatMap((t) => (t.promotionId ? [t.promotionId] : []));
}

export function variantLabel(v: { color: string | null; size: string | null }, productName: string): string {
  return [productName, v.color, v.size].filter(Boolean).join(" · ");
}
