import { describe, expect, it } from "vitest";
import { calculateTotals } from "@/lib/pricing/cart-totals";
import { $, input, line, promo, twoForOne } from "./helpers";

const settings = (transfer: number | null, cash: number | null) => ({
  shippingCost: $(9000),
  freeShippingThreshold: null,
  paymentDiscountPercent: { TRANSFER: transfer, CASH: cash },
});

describe("totales del carrito", () => {
  it("suma precio × cantidad de cada línea, con precios distintos por variante", () => {
    const r = calculateTotals(input({ lines: [line("casco-xl", 95000, 1), line("guantes", 15000, 3)] }));
    expect(r.subtotal).toBe($(95000 + 45000));
    expect(r.lines.map((l) => l.gross)).toEqual([$(95000), $(45000)]);
    expect(r.total).toBe($(140000) + $(9000));
  });

  it("carrito vacío", () => {
    const r = calculateTotals(input({ lines: [] }));
    expect(r.subtotal).toBe(0);
    expect(r.total).toBe($(9000));
  });

  it("sin forma de entrega elegida no suma envío", () => {
    const r = calculateTotals(input({ delivery: null, lines: [line("a", 1000)] }));
    expect(r.shippingCost).toBe(0);
    expect(r.total).toBe($(1000));
  });

  it("rechaza cantidades o precios inválidos", () => {
    expect(() => calculateTotals(input({ lines: [line("a", 1000, 0)] }))).toThrow();
    expect(() => calculateTotals(input({ lines: [{ variantId: "a", unitPrice: -1, quantity: 1, promotionIds: [] }] }))).toThrow();
    expect(() => calculateTotals(input({ lines: [line("a", 1000, 1.5)] }))).toThrow();
  });

  it("si dos porcentajes aplican a la misma unidad, se usa el mayor", () => {
    const r = calculateTotals(
      input({
        lines: [line("a", 1000, 1, ["p10", "p20"])],
        promotions: [
          promo("p10", { type: "PERCENTAGE", percent: 10, scope: "TAGGED" }),
          promo("p20", { type: "PERCENTAGE", percent: 20, scope: "TAGGED" }),
        ],
      }),
    );
    expect(r.promotionDiscount).toBe($(200));
    expect(r.appliedPromotions.map((a) => a.id)).toEqual(["p20"]);
  });
});

describe("descuento por medio de pago", () => {
  it("transferencia: se aplica sobre el subtotal con promociones, sin envío", () => {
    const r = calculateTotals(
      input({
        settings: settings(10, null),
        paymentMethod: "TRANSFER",
        lines: [line("a", 89990, 2, ["2x1"])],
        promotions: [twoForOne("2x1")],
      }),
    );
    expect(r.subtotalAfterPromotions).toBe($(89990));
    expect(r.paymentDiscountPercent).toBe(10);
    expect(r.paymentDiscount).toBe($(8999));
    expect(r.total).toBe($(89990) - $(8999) + $(9000));
  });

  it("efectivo con retiro: usa el porcentaje del efectivo y envío $0", () => {
    const r = calculateTotals(
      input({ settings: settings(10, 15), paymentMethod: "CASH", delivery: "PICKUP", lines: [line("a", 100000)] }),
    );
    expect(r.paymentDiscount).toBe($(15000));
    expect(r.total).toBe($(85000));
  });

  it("deshabilitado (null): sin descuento", () => {
    const r = calculateTotals(input({ settings: settings(null, null), lines: [line("a", 100000)] }));
    expect(r.paymentDiscount).toBe(0);
    expect(r.paymentDiscountPercent).toBe(0);
  });

  it("sin medio de pago elegido: sin descuento", () => {
    const r = calculateTotals(input({ settings: settings(10, 10), paymentMethod: null, lines: [line("a", 100000)] }));
    expect(r.paymentDiscount).toBe(0);
  });

  it("redondea al centavo", () => {
    const r = calculateTotals(input({ settings: settings(12.5, null), delivery: "PICKUP", lines: [line("a", 9.99)] }));
    expect(r.paymentDiscount).toBe(125); // 12,5 % de 999 centavos = 124,875
    expect(r.total).toBe(999 - 125);
  });
});
