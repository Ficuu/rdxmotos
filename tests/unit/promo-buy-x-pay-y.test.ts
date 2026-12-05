import { describe, expect, it } from "vitest";
import { calculateTotals } from "@/lib/pricing/cart-totals";
import { $, input, line, NOW, promo, twoForOne } from "./helpers";

const P = "2x1";

describe("llevá 2 pagá 1, por unidades", () => {
  it("dos cascos del mismo modelo en líneas distintas (Negro M y Rojo L): se paga uno", () => {
    const r = calculateTotals(
      input({
        lines: [line("rh5-negro-m", 89990, 1, [P]), line("rh5-rojo-l", 89990, 1, [P])],
        promotions: [twoForOne(P)],
      }),
    );
    expect(r.subtotal).toBe($(179980));
    expect(r.promotionDiscount).toBe($(89990));
    expect(r.subtotalAfterPromotions).toBe($(89990));
    // a igual precio se bonifica la segunda unidad
    expect(r.lines.map((l) => l.freeUnits)).toEqual([0, 1]);
    expect(r.appliedPromotions).toEqual([{ id: P, name: P, type: "BUY_X_PAY_Y", amount: $(89990) }]);
  });

  it("dos unidades en la misma línea: se paga una", () => {
    const r = calculateTotals(input({ lines: [line("rh5-negro-m", 89990, 2, [P])], promotions: [twoForOne(P)] }));
    expect(r.subtotalAfterPromotions).toBe($(89990));
    expect(r.lines[0]!.freeUnits).toBe(1);
  });

  it("una sola unidad: no hay bonificación", () => {
    const r = calculateTotals(input({ lines: [line("rh5-negro-m", 89990, 1, [P])], promotions: [twoForOne(P)] }));
    expect(r.promotionDiscount).toBe(0);
    expect(r.appliedPromotions).toEqual([]);
  });

  it("tres unidades: se pagan dos", () => {
    const r = calculateTotals(
      input({
        lines: [line("a", 89990, 1, [P]), line("b", 89990, 1, [P]), line("c", 89990, 1, [P])],
        promotions: [twoForOne(P)],
      }),
    );
    expect(r.subtotalAfterPromotions).toBe($(179980));
  });

  it("cuatro unidades en tres líneas: se pagan dos", () => {
    const r = calculateTotals(
      input({
        lines: [line("a", 89990, 2, [P]), line("b", 89990, 1, [P]), line("c", 89990, 1, [P])],
        promotions: [twoForOne(P)],
      }),
    );
    expect(r.subtotalAfterPromotions).toBe($(179980));
    expect(r.lines.reduce((n, l) => n + l.freeUnits, 0)).toBe(2);
  });

  it("modelos distintos con el mismo tag: se bonifica la unidad más barata", () => {
    const r = calculateTotals(
      input({ lines: [line("rh5", 89990, 1, [P]), line("h5", 79990, 1, [P])], promotions: [twoForOne(P)] }),
    );
    expect(r.promotionDiscount).toBe($(79990));
    expect(r.lines.find((l) => l.variantId === "h5")!.freeUnits).toBe(1);
    expect(r.lines.find((l) => l.variantId === "rh5")!.freeUnits).toBe(0);
  });

  it("los productos sin el tag no cuentan para la promoción", () => {
    const r = calculateTotals(
      input({ lines: [line("rh5", 89990, 1, [P]), line("campera", 120000, 1)], promotions: [twoForOne(P)] }),
    );
    expect(r.promotionDiscount).toBe(0);
  });

  it("con alcance ALL aplica a todos los productos", () => {
    const all = promo(P, { type: "BUY_X_PAY_Y", buy: 2, pay: 1, scope: "ALL" });
    const r = calculateTotals(input({ lines: [line("a", 1000), line("b", 3000)], promotions: [all] }));
    expect(r.promotionDiscount).toBe($(1000));
  });

  it("llevá 3 pagá 2", () => {
    const r = calculateTotals(
      input({
        lines: [line("a", 1000, 3, ["3x2"]), line("b", 500, 3, ["3x2"])],
        promotions: [promo("3x2", { type: "BUY_X_PAY_Y", buy: 3, pay: 2, scope: "TAGGED" })],
      }),
    );
    // 6 unidades → 2 bonificadas, las dos más baratas (500 cada una)
    expect(r.promotionDiscount).toBe($(1000));
  });

  it("fuera de vigencia no aplica", () => {
    const vencida = promo(P, { type: "BUY_X_PAY_Y", buy: 2, pay: 1, scope: "TAGGED" }, {
      endsAt: new Date(NOW.getTime() - 1),
    });
    const futura = promo("f", { type: "BUY_X_PAY_Y", buy: 2, pay: 1, scope: "TAGGED" }, {
      startsAt: new Date(NOW.getTime() + 1),
    });
    const r = calculateTotals(
      input({ lines: [line("a", 89990, 2, [P, "f"])], promotions: [vencida, futura] }),
    );
    expect(r.promotionDiscount).toBe(0);
  });

  it("una unidad bonificada no recibe además el descuento porcentual", () => {
    const pct = promo("pct", { type: "PERCENTAGE", percent: 10, scope: "TAGGED" });
    const r = calculateTotals(
      input({ lines: [line("a", 1000, 2, [P, "pct"])], promotions: [twoForOne(P), pct] }),
    );
    // una unidad gratis (1000) + 10 % de la otra (100)
    expect(r.promotionDiscount).toBe($(1100));
    expect(r.appliedPromotions.map((a) => [a.id, a.amount])).toEqual([
      [P, $(1000)],
      ["pct", $(100)],
    ]);
  });
});
