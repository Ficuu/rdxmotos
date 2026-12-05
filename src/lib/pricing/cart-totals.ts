import { percentOf, type Cents } from "@/lib/money";
import type { PromotionRule } from "@/lib/pricing/promotion-config";

export type DeliveryMethod = "HOME" | "BRANCH" | "PICKUP";
export type PaymentMethod = "TRANSFER" | "CASH";

export interface PricingLine {
  variantId: string;
  /** Precio unitario efectivo (el de la variante o, si no tiene, el del producto). */
  unitPrice: Cents;
  quantity: number;
  /** Promociones asociadas a los tags del producto. */
  promotionIds: readonly string[];
}

export interface PricingPromotion {
  id: string;
  name: string;
  rule: PromotionRule;
  startsAt: Date | null;
  endsAt: Date | null;
}

export interface PricingSettings {
  shippingCost: Cents;
  freeShippingThreshold: Cents | null;
  /** Porcentaje vigente por medio de pago; null si el descuento está deshabilitado. */
  paymentDiscountPercent: Record<PaymentMethod, number | null>;
}

export interface PricingInput {
  lines: readonly PricingLine[];
  promotions: readonly PricingPromotion[];
  settings: PricingSettings;
  delivery: DeliveryMethod | null;
  paymentMethod: PaymentMethod | null;
  now: Date;
}

export interface AppliedPromotion {
  id: string;
  name: string;
  type: PromotionRule["type"];
  amount: Cents;
}

export interface LineResult {
  variantId: string;
  unitPrice: Cents;
  quantity: number;
  gross: Cents;
  discount: Cents;
  total: Cents;
  /** Unidades bonificadas por promociones "llevá X pagá Y". */
  freeUnits: number;
}

export interface PricingResult {
  lines: LineResult[];
  subtotal: Cents;
  promotionDiscount: Cents;
  subtotalAfterPromotions: Cents;
  paymentDiscountPercent: number;
  paymentDiscount: Cents;
  freeShipping: boolean;
  shippingCost: Cents;
  total: Cents;
  appliedPromotions: AppliedPromotion[];
}

interface Unit {
  line: number;
  price: Cents;
  discount: Cents;
  free: boolean;
}

export function isPromotionActive(p: PricingPromotion, now: Date): boolean {
  return (!p.startsAt || p.startsAt <= now) && (!p.endsAt || now <= p.endsAt);
}

function appliesTo(p: PricingPromotion, line: PricingLine): boolean {
  return p.rule.scope === "ALL" || line.promotionIds.includes(p.id);
}

/**
 * Calcula los totales del carrito. Orden:
 * subtotal → "llevá X pagá Y" → porcentaje → descuento por medio de pago → envío → total.
 *
 * - "Llevá X pagá Y" cuenta unidades, no líneas: cada unidad puede ser de otro color o talle.
 *   Se bonifican floor(n / X) × (X − Y) unidades, empezando por las más baratas; a igual precio,
 *   las de las últimas líneas ("el segundo es gratis").
 * - Una unidad bonificada no recibe otro descuento. Si varios porcentajes aplican a la misma
 *   unidad, se usa el mayor.
 * - El descuento por medio de pago se calcula sobre el subtotal con promociones, sin envío.
 * - El envío es gratis con retiro en el local, o si el subtotal con promociones alcanza el
 *   umbral de la configuración o el de una promoción de envío gratis vigente.
 */
export function calculateTotals(input: PricingInput): PricingResult {
  for (const line of input.lines) {
    if (!Number.isInteger(line.quantity) || line.quantity < 1) {
      throw new Error(`Cantidad inválida para la variante ${line.variantId}`);
    }
    if (!Number.isSafeInteger(line.unitPrice) || line.unitPrice < 0) {
      throw new Error(`Precio inválido para la variante ${line.variantId}`);
    }
  }

  const active = input.promotions.filter((p) => isPromotionActive(p, input.now));
  const applied = new Map<string, AppliedPromotion>();
  const addApplied = (p: PricingPromotion, amount: Cents) => {
    if (amount <= 0) return;
    const prev = applied.get(p.id);
    if (prev) prev.amount += amount;
    else applied.set(p.id, { id: p.id, name: p.name, type: p.rule.type, amount });
  };

  const units: Unit[] = input.lines.flatMap((line, index) =>
    Array.from({ length: line.quantity }, () => ({ line: index, price: line.unitPrice, discount: 0, free: false })),
  );

  // 1. Llevá X pagá Y
  for (const promo of active) {
    if (promo.rule.type !== "BUY_X_PAY_Y") continue;
    const { buy, pay } = promo.rule;
    const eligible = units
      .filter((u) => !u.free && appliesTo(promo, input.lines[u.line]!))
      .sort((a, b) => a.price - b.price || b.line - a.line);
    const freeCount = Math.floor(eligible.length / buy) * (buy - pay);
    for (const unit of eligible.slice(0, freeCount)) {
      unit.free = true;
      unit.discount = unit.price;
      addApplied(promo, unit.price);
    }
  }

  // 2. Porcentaje: el mayor que aplique a cada unidad no bonificada
  const percentPromos = active.filter((p) => p.rule.type === "PERCENTAGE");
  for (const unit of units) {
    if (unit.free) continue;
    let best: { promo: PricingPromotion; amount: Cents } | undefined;
    for (const promo of percentPromos) {
      if (promo.rule.type !== "PERCENTAGE" || !appliesTo(promo, input.lines[unit.line]!)) continue;
      const amount = percentOf(unit.price, promo.rule.percent);
      if (!best || amount > best.amount) best = { promo, amount };
    }
    if (best) {
      unit.discount = best.amount;
      addApplied(best.promo, best.amount);
    }
  }

  const lines: LineResult[] = input.lines.map((line, index) => {
    const own = units.filter((u) => u.line === index);
    const gross = line.unitPrice * line.quantity;
    const discount = own.reduce((sum, u) => sum + u.discount, 0);
    return {
      variantId: line.variantId,
      unitPrice: line.unitPrice,
      quantity: line.quantity,
      gross,
      discount,
      total: gross - discount,
      freeUnits: own.filter((u) => u.free).length,
    };
  });

  const subtotal = lines.reduce((sum, l) => sum + l.gross, 0);
  const promotionDiscount = lines.reduce((sum, l) => sum + l.discount, 0);
  const subtotalAfterPromotions = subtotal - promotionDiscount;

  // 3. Descuento por medio de pago
  const paymentDiscountPercent = input.paymentMethod
    ? (input.settings.paymentDiscountPercent[input.paymentMethod] ?? 0)
    : 0;
  const paymentDiscount = percentOf(subtotalAfterPromotions, paymentDiscountPercent);

  // 4. Envío
  let freeShipping = input.delivery === "PICKUP";
  const threshold = input.settings.freeShippingThreshold;
  if (!freeShipping && threshold !== null && subtotalAfterPromotions >= threshold) {
    freeShipping = true;
  }
  if (!freeShipping) {
    for (const promo of active) {
      if (promo.rule.type !== "FREE_SHIPPING_OVER") continue;
      const hasEligible = input.lines.some((l) => appliesTo(promo, l));
      if (hasEligible && subtotalAfterPromotions >= promo.rule.minSubtotal) {
        freeShipping = true;
        break;
      }
    }
  }
  const shippingCost = input.delivery === null || freeShipping ? 0 : input.settings.shippingCost;

  return {
    lines,
    subtotal,
    promotionDiscount,
    subtotalAfterPromotions,
    paymentDiscountPercent,
    paymentDiscount,
    freeShipping,
    shippingCost,
    total: subtotalAfterPromotions - paymentDiscount + shippingCost,
    appliedPromotions: [...applied.values()],
  };
}
