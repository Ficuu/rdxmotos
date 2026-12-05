import { describe, expect, it } from "vitest";
import { parsePromotionRule } from "@/lib/pricing/promotion-config";

describe("configuración de promociones", () => {
  it("llevá X pagá Y: valida y aplica alcance por defecto", () => {
    expect(parsePromotionRule("BUY_X_PAY_Y", { buy: 2, pay: 1 })).toEqual({
      type: "BUY_X_PAY_Y",
      buy: 2,
      pay: 1,
      scope: "TAGGED",
    });
    expect(() => parsePromotionRule("BUY_X_PAY_Y", { buy: 2, pay: 2 })).toThrow();
    expect(() => parsePromotionRule("BUY_X_PAY_Y", { buy: 1, pay: 0 })).toThrow();
    expect(() => parsePromotionRule("BUY_X_PAY_Y", { buy: "2", pay: 1 })).toThrow();
  });

  it("porcentaje: entre 0 (excluido) y 100", () => {
    expect(parsePromotionRule("PERCENTAGE", { percent: 15, scope: "ALL" })).toEqual({
      type: "PERCENTAGE",
      percent: 15,
      scope: "ALL",
    });
    expect(() => parsePromotionRule("PERCENTAGE", { percent: 0 })).toThrow();
    expect(() => parsePromotionRule("PERCENTAGE", { percent: 101 })).toThrow();
  });

  it("envío gratis: el mínimo se carga en pesos y se pasa a centavos", () => {
    expect(parsePromotionRule("FREE_SHIPPING_OVER", { minSubtotal: 150000 })).toEqual({
      type: "FREE_SHIPPING_OVER",
      minSubtotal: 15_000_000,
      scope: "TAGGED",
    });
    expect(() => parsePromotionRule("FREE_SHIPPING_OVER", { minSubtotal: -1 })).toThrow();
  });
});
