import type { PrismaClient } from "@/generated/prisma/client";
import { toCents, type Cents } from "@/lib/money";
import { calculateTotals, type AppliedPromotion, type DeliveryMethod, type PaymentMethod } from "@/lib/pricing/cart-totals";
import { loadActivePromotions, loadSettings, toPricingSettings } from "@/lib/pricing/load";

export interface QuoteInput {
  items: { variantId: string; quantity: number }[];
  delivery: DeliveryMethod | null;
  paymentMethod: PaymentMethod | null;
}

export interface QuoteLine {
  variantId: string;
  productName: string;
  slug: string;
  image: string | null;
  color: string | null;
  size: string | null;
  unitPrice: Cents;
  /** Cantidad cotizada (ajustada al stock disponible). */
  quantity: number;
  requested: number;
  stock: number;
  discount: Cents;
  total: Cents;
  freeUnits: number;
}

export interface QuoteResult {
  lines: QuoteLine[];
  /** Variantes del carrito que ya no se venden (eliminadas, inactivas o sin stock). */
  removed: { variantId: string; name: string | null }[];
  /** Líneas cuya cantidad se redujo al stock disponible. */
  adjusted: string[];
  subtotal: Cents;
  promotionDiscount: Cents;
  subtotalAfterPromotions: Cents;
  paymentDiscountPercent: number;
  paymentDiscount: Cents;
  freeShipping: boolean;
  shippingCost: Cents;
  total: Cents;
  appliedPromotions: AppliedPromotion[];
  /** Cuánto falta para el envío gratis por monto (null si no hay umbral o ya se alcanzó). */
  missingForFreeShipping: Cents | null;
}

/**
 * Recalcula el carrito en el servidor con precios, stock y promociones vigentes.
 * Lo guardado en el navegador nunca se usa como precio.
 */
export async function quoteCart(client: PrismaClient, input: QuoteInput, now = new Date()): Promise<QuoteResult> {
  const requested = new Map<string, number>();
  for (const item of input.items) requested.set(item.variantId, (requested.get(item.variantId) ?? 0) + item.quantity);

  const [variants, settings, promotions] = await Promise.all([
    client.productVariant.findMany({
      where: { id: { in: [...requested.keys()] } },
      include: {
        product: {
          include: {
            tags: { where: { active: true }, select: { promotionId: true } },
            images: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }], select: { url: true, color: true } },
          },
        },
      },
    }),
    loadSettings(client),
    loadActivePromotions(client, now),
  ]);
  const byId = new Map(variants.map((v) => [v.id, v]));

  const removed: QuoteResult["removed"] = [];
  const adjusted: string[] = [];
  const kept: { v: (typeof variants)[number]; quantity: number; requested: number }[] = [];
  for (const [variantId, qty] of requested) {
    const v = byId.get(variantId);
    if (!v || !v.active || !v.product.active || v.stock <= 0) {
      removed.push({ variantId, name: v ? [v.product.name, v.color, v.size].filter(Boolean).join(" · ") : null });
      continue;
    }
    const quantity = Math.min(qty, v.stock);
    if (quantity < qty) adjusted.push(variantId);
    kept.push({ v, quantity, requested: qty });
  }

  const pricingSettings = toPricingSettings(settings);
  const totals = calculateTotals({
    lines: kept.map(({ v, quantity }) => ({
      variantId: v.id,
      quantity,
      unitPrice: toCents(v.price ?? v.product.price),
      promotionIds: v.product.tags.flatMap((t) => (t.promotionId ? [t.promotionId] : [])),
    })),
    promotions,
    settings: pricingSettings,
    delivery: input.delivery,
    paymentMethod: input.paymentMethod,
    now,
  });
  const resultById = new Map(totals.lines.map((l) => [l.variantId, l]));

  const threshold = pricingSettings.freeShippingThreshold;
  return {
    lines: kept.map(({ v, quantity, requested: req }) => {
      const r = resultById.get(v.id)!;
      const image = v.product.images.find((i) => i.color && i.color === v.color) ?? v.product.images[0];
      return {
        variantId: v.id,
        productName: v.product.name,
        slug: v.product.slug,
        image: image?.url ?? null,
        color: v.color,
        size: v.size,
        unitPrice: r.unitPrice,
        quantity,
        requested: req,
        stock: v.stock,
        discount: r.discount,
        total: r.total,
        freeUnits: r.freeUnits,
      };
    }),
    removed,
    adjusted,
    subtotal: totals.subtotal,
    promotionDiscount: totals.promotionDiscount,
    subtotalAfterPromotions: totals.subtotalAfterPromotions,
    paymentDiscountPercent: totals.paymentDiscountPercent,
    paymentDiscount: totals.paymentDiscount,
    freeShipping: totals.freeShipping,
    shippingCost: totals.shippingCost,
    total: totals.total,
    appliedPromotions: totals.appliedPromotions,
    missingForFreeShipping:
      threshold !== null && !totals.freeShipping && totals.subtotalAfterPromotions < threshold ? threshold - totals.subtotalAfterPromotions : null,
  };
}
