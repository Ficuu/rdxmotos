import { z } from "zod";
import { toCents, type Cents } from "@/lib/money";

/**
 * Alcance de una promoción:
 * - TAGGED: solo los productos que tienen un tag asociado a la promoción (por defecto).
 * - ALL: todos los productos.
 */
export const promotionScope = z.enum(["TAGGED", "ALL"]).default("TAGGED");

const buyXPayY = z
  .object({
    buy: z.number().int().min(2).max(20),
    pay: z.number().int().min(1),
    scope: promotionScope,
  })
  .refine((c) => c.pay < c.buy, { message: "pay debe ser menor que buy", path: ["pay"] });

const percentage = z.object({
  percent: z.number().gt(0).max(100),
  scope: promotionScope,
});

/** minSubtotal en pesos (como lo carga el admin). */
const freeShippingOver = z.object({
  minSubtotal: z.number().min(0),
  scope: promotionScope,
});

export const promotionConfigSchemas = {
  BUY_X_PAY_Y: buyXPayY,
  PERCENTAGE: percentage,
  FREE_SHIPPING_OVER: freeShippingOver,
} as const;

export type PromotionType = keyof typeof promotionConfigSchemas;
export type Scope = z.infer<typeof promotionScope>;

export type PromotionRule =
  | { type: "BUY_X_PAY_Y"; buy: number; pay: number; scope: Scope }
  | { type: "PERCENTAGE"; percent: number; scope: Scope }
  | { type: "FREE_SHIPPING_OVER"; minSubtotal: Cents; scope: Scope };

/** Valida el JSON de configuración según el tipo. Lanza ZodError si es inválido. */
export function parsePromotionRule(type: PromotionType, config: unknown): PromotionRule {
  switch (type) {
    case "BUY_X_PAY_Y": {
      const c = buyXPayY.parse(config);
      return { type, ...c };
    }
    case "PERCENTAGE": {
      const c = percentage.parse(config);
      return { type, ...c };
    }
    case "FREE_SHIPPING_OVER": {
      const c = freeShippingOver.parse(config);
      return { type, minSubtotal: toCents(c.minSubtotal), scope: c.scope };
    }
  }
}
