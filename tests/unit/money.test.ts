import { describe, expect, it } from "vitest";
import { formatARS, fromCents, percentOf, toCents } from "@/lib/money";

describe("toCents", () => {
  it("convierte strings de Decimal", () => {
    expect(toCents("89990")).toBe(8_999_000);
    expect(toCents("89990.5")).toBe(8_999_050);
    expect(toCents("0.01")).toBe(1);
    expect(toCents({ toString: () => "179980.00" })).toBe(17_998_000);
  });

  it("redondea al centavo, mitad hacia arriba", () => {
    expect(toCents("1.005")).toBe(101);
    expect(toCents("1.004")).toBe(100);
    expect(toCents(0.1 + 0.2)).toBe(30);
  });

  it("rechaza valores no numéricos", () => {
    expect(() => toCents("abc")).toThrow();
    expect(() => toCents("1,50")).toThrow();
  });
});

describe("fromCents y formatARS", () => {
  it("vuelve al formato de la base", () => {
    expect(fromCents(8_999_000)).toBe("89990.00");
    expect(fromCents(5)).toBe("0.05");
  });

  it("formatea como en la tienda", () => {
    expect(formatARS(8_999_000)).toBe("$89.990,00");
  });
});

describe("percentOf", () => {
  it("calcula porcentajes con decimales y redondea", () => {
    expect(percentOf(8_999_000, 10)).toBe(899_900);
    expect(percentOf(999, 12.5)).toBe(125); // 124,875 → 125
    expect(percentOf(1000, 0)).toBe(0);
  });
});
