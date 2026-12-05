import type { PricingInput, PricingLine, PricingPromotion } from "@/lib/pricing/cart-totals";
import type { PromotionRule } from "@/lib/pricing/promotion-config";

export const NOW = new Date("2026-12-05T12:00:00Z");

/** Pesos → centavos, para escribir los tests en pesos. */
export const $ = (pesos: number) => Math.round(pesos * 100);

export function line(variantId: string, pesos: number, quantity = 1, promotionIds: string[] = []): PricingLine {
  return { variantId, unitPrice: $(pesos), quantity, promotionIds };
}

export function promo(id: string, rule: PromotionRule, dates: { startsAt?: Date; endsAt?: Date } = {}): PricingPromotion {
  return { id, name: id, rule, startsAt: dates.startsAt ?? null, endsAt: dates.endsAt ?? null };
}

export const twoForOne = (id = "2x1"): PricingPromotion =>
  promo(id, { type: "BUY_X_PAY_Y", buy: 2, pay: 1, scope: "TAGGED" });

export function input(overrides: Partial<PricingInput> = {}): PricingInput {
  return {
    lines: [],
    promotions: [],
    settings: {
      shippingCost: $(9000),
      freeShippingThreshold: null,
      paymentDiscountPercent: { TRANSFER: null, CASH: null },
    },
    delivery: "HOME",
    paymentMethod: "TRANSFER",
    now: NOW,
    ...overrides,
  };
}
