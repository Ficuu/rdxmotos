import { describe, expect, it } from "vitest";
import { calculateTotals } from "@/lib/pricing/cart-totals";
import { $, input, line, promo, twoForOne } from "./helpers";

const withThreshold = (pesos: number | null) =>
  input({
    settings: {
      shippingCost: $(9000),
      freeShippingThreshold: pesos === null ? null : $(pesos),
      paymentDiscountPercent: { TRANSFER: null, CASH: null },
    },
  });

describe("envío gratis por umbral", () => {
  it("justo en el umbral: gratis", () => {
    const r = calculateTotals({ ...withThreshold(100000), lines: [line("a", 100000)] });
    expect(r.freeShipping).toBe(true);
    expect(r.shippingCost).toBe(0);
    expect(r.total).toBe($(100000));
  });

  it("un centavo por debajo: se cobra el envío", () => {
    const r = calculateTotals({ ...withThreshold(100000), lines: [line("a", 99999.99)] });
    expect(r.freeShipping).toBe(false);
    expect(r.shippingCost).toBe($(9000));
    expect(r.total).toBe($(99999.99) + $(9000));
  });

  it("por encima: gratis", () => {
    const r = calculateTotals({ ...withThreshold(100000), lines: [line("a", 150000)] });
    expect(r.shippingCost).toBe(0);
  });

  it("sin umbral configurado: siempre se cobra", () => {
    const r = calculateTotals({ ...withThreshold(null), lines: [line("a", 1_000_000)] });
    expect(r.shippingCost).toBe($(9000));
  });

  it("el umbral se compara con el subtotal después de promociones", () => {
    // 2 × 89.990 = 179.980, con 2x1 queda 89.990 < 100.000
    const r = calculateTotals({
      ...withThreshold(100000),
      lines: [line("a", 89990, 2, ["2x1"])],
      promotions: [twoForOne("2x1")],
    });
    expect(r.subtotal).toBe($(179980));
    expect(r.shippingCost).toBe($(9000));
  });

  it("el umbral no considera el descuento por medio de pago", () => {
    const base = withThreshold(100000);
    const r = calculateTotals({
      ...base,
      settings: { ...base.settings, paymentDiscountPercent: { TRANSFER: 10, CASH: null } },
      lines: [line("a", 100000)],
    });
    expect(r.paymentDiscount).toBe($(10000));
    expect(r.shippingCost).toBe(0);
  });
});

describe("promoción de envío gratis", () => {
  it("global, sobre un monto mínimo", () => {
    const p = promo("fs", { type: "FREE_SHIPPING_OVER", minSubtotal: $(50000), scope: "ALL" });
    expect(calculateTotals({ ...withThreshold(null), lines: [line("a", 50000)], promotions: [p] }).shippingCost).toBe(0);
    expect(calculateTotals({ ...withThreshold(null), lines: [line("a", 49999)], promotions: [p] }).shippingCost).toBe(
      $(9000),
    );
  });

  it("asociada a un tag (badge ENVÍO GRATIS) con mínimo 0: gratis si hay un producto con el tag", () => {
    const p = promo("envio", { type: "FREE_SHIPPING_OVER", minSubtotal: 0, scope: "TAGGED" });
    const conTag = calculateTotals({ ...withThreshold(null), lines: [line("casco", 89990, 1, ["envio"])], promotions: [p] });
    const sinTag = calculateTotals({ ...withThreshold(null), lines: [line("guantes", 15000)], promotions: [p] });
    expect(conTag.shippingCost).toBe(0);
    expect(sinTag.shippingCost).toBe($(9000));
  });
});

describe("retiro en el local", () => {
  it("el envío es $0 aunque no se alcance ningún umbral", () => {
    const r = calculateTotals({ ...withThreshold(null), delivery: "PICKUP", lines: [line("a", 1000)] });
    expect(r.freeShipping).toBe(true);
    expect(r.shippingCost).toBe(0);
  });
});
