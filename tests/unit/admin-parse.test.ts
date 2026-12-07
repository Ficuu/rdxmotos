import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "@/lib/admin/csv";
import { assertId, formToObject, idField, isId, optionalIdField, parseMoneyInput, slugify } from "@/lib/admin/parse";
import { isSlug } from "@/lib/validation/params";
import { productSchema, promotionBaseSchema, settingsSchema } from "@/lib/admin/schemas";
import { fromDateTimeLocal, toDateTimeLocal } from "@/lib/dates";

describe("parseMoneyInput", () => {
  it.each([
    ["89990", 8_999_000],
    ["89990.5", 8_999_050],
    ["89990,50", 8_999_050],
    ["89.990", 8_999_000],
    ["1.234.567,89", 123_456_789],
    ["$ 89.990", 8_999_000],
    ["89.99", 8_999],
    ["0", 0],
    ["10.123", 1_012_300],
  ])("%s → %i centavos", (input, cents) => {
    expect(parseMoneyInput(input)).toBe(cents);
  });

  it.each(["", "abc", "1,2,3", "89.990.5", "-10", "10.1234"])("rechaza %j", (input) => {
    expect(parseMoneyInput(input)).toBeNull();
  });
});

describe("slugify", () => {
  it("quita acentos, espacios y símbolos", () => {
    expect(slugify("Casco LS2 Rapid — Ñandú Edición!")).toBe("casco-ls2-rapid-nandu-edicion");
  });
});

describe("formToObject", () => {
  it("convierte los campos repetidos en array", () => {
    const fd = new FormData();
    fd.append("name", "Casco");
    fd.append("tagIds", "a");
    fd.append("tagIds", "b");
    expect(formToObject(fd, ["tagIds", "categoryIds"])).toEqual({ name: "Casco", tagIds: ["a", "b"], categoryIds: [] });
  });
});

describe("productSchema", () => {
  const base = { name: "Casco", price: "89.990", active: "on", categoryIds: [], tagIds: [] };

  it("convierte precios a centavos y checkboxes a booleanos", () => {
    const p = productSchema.parse({ ...base, compareAtPrice: "", weightGrams: "1500" });
    expect(p).toMatchObject({ price: 8_999_000, compareAtPrice: undefined, active: true, featured: false, weightGrams: 1500 });
  });

  it("el precio anterior tiene que ser mayor al de lista", () => {
    const r = productSchema.safeParse({ ...base, compareAtPrice: "80000" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(["compareAtPrice"]);
  });
});

describe("promotionBaseSchema", () => {
  it("interpreta las fechas en hora argentina y exige fin posterior al inicio", () => {
    const ok = promotionBaseSchema.parse({ name: "2x1", type: "BUY_X_PAY_Y", startsAt: "2026-12-01T00:00", endsAt: "" });
    expect(ok.startsAt?.toISOString()).toBe("2026-12-01T03:00:00.000Z");
    const bad = promotionBaseSchema.safeParse({ name: "2x1", type: "BUY_X_PAY_Y", startsAt: "2026-12-02T00:00", endsAt: "2026-12-01T00:00" });
    expect(bad.success).toBe(false);
  });
});

describe("settingsSchema", () => {
  const base = { storeName: "RDX Motos", shippingCost: "5000", transferDiscountPercent: "0", cashDiscountPercent: "0", sender: {} };

  it("el efectivo requiere retiro en el local", () => {
    const r = settingsSchema.safeParse({ ...base, cashEnabled: "on" });
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.path.join("."))).toContain("cashEnabled");
  });

  it("valida CBU de 22 dígitos y normaliza el WhatsApp", () => {
    const r = settingsSchema.safeParse({ ...base, bankCbu: "123", whatsapp: "+54 9 351 123-4567" });
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.path.join("."))).toEqual(["bankCbu"]);
    const ok = settingsSchema.parse({ ...base, whatsapp: "+54 9 351 123-4567" });
    expect(ok.whatsapp).toBe("5493511234567");
  });

  it("un descuento activado necesita porcentaje", () => {
    const r = settingsSchema.safeParse({ ...base, transferDiscountEnabled: "on" });
    expect(r.error?.issues.map((i) => i.path.join("."))).toEqual(["transferDiscountPercent"]);
  });
});

describe("fechas", () => {
  it("datetime-local ida y vuelta en hora argentina", () => {
    const d = fromDateTimeLocal("2026-12-24T21:30")!;
    expect(d.toISOString()).toBe("2026-12-25T00:30:00.000Z");
    expect(toDateTimeLocal(d)).toBe("2026-12-24T21:30");
    expect(fromDateTimeLocal("24/12/2026")).toBeNull();
  });
});

describe("CSV", () => {
  it("escapa comillas, separadores y neutraliza fórmulas", () => {
    expect(csvCell('Juan "el" Pérez')).toBe('"Juan ""el"" Pérez"');
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell("=HYPERLINK(\"x\")")).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell("+5491")).toBe("'+5491");
    expect(csvCell(null)).toBe("");
    expect(toCsv([["email"], ["a@b.com"]])).toBe("﻿email\r\na@b.com\r\n");
  });
});

describe("contrastRatio", () => {
  it("calcula la relación WCAG", async () => {
    const { contrastRatio } = await import("@/lib/color");
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#ffffff", "#ff0000")).toBeCloseTo(4.0, 1);
    expect(contrastRatio("#cc0000", "#ffffff")).toBeCloseTo(5.89, 1);
    expect(contrastRatio("#e60000", "#ffffff")).toBeGreaterThan(4.5);
  });
});

describe("settingsSchema: beneficios", () => {
  const base = { storeName: "RDX Motos", shippingCost: "5000", transferDiscountPercent: "0", cashDiscountPercent: "0", sender: {} };
  it("descarta filas vacías y exige título si hay texto", () => {
    const ok = settingsSchema.safeParse({ ...base, benefits: [{ title: "Cuotas", text: "Sin interés" }, { title: "", text: "" }] });
    expect(ok.success && ok.data.benefits).toEqual([{ title: "Cuotas", text: "Sin interés" }]);
    const bad = settingsSchema.safeParse({ ...base, benefits: [{ title: "", text: "Solo texto" }] });
    expect(bad.success).toBe(false);
    expect(bad.error?.issues[0]?.path).toEqual(["benefits", 0, "title"]);
  });
});

describe("ids y slugs que llegan del navegador", () => {
  it("assertId acepta ids y corta todo lo demás antes de llegar a la base", () => {
    expect(() => assertId("clx0abc123def456ghi789jk")).not.toThrow();
    expect(() => assertId("e2erh5")).not.toThrow();
    for (const bad of ["", " ", "a b", "x".repeat(41), "../etc", { not: null }, ["id"], 42, null, undefined]) {
      expect(() => assertId(bad), JSON.stringify(bad)).toThrow("Id inválido");
    }
    expect(isId("abc_DEF-123")).toBe(true);
    expect(isId({ in: ["a"] })).toBe(false);
  });

  it("los ids de categorías, tags y marcas en los formularios también se validan", () => {
    expect(idField.safeParse("e2ecascos").success).toBe(true);
    expect(idField.safeParse("cascos; DROP").success).toBe(false);
    expect(optionalIdField.parse("")).toBeUndefined();
  });

  it("isSlug solo deja pasar slugs", () => {
    expect(isSlug("casco-halcon-rh5")).toBe(true);
    for (const bad of ["Casco", "casco--rh5", "-casco", "casco rh5", "a".repeat(81), ["casco"], { contains: "a" }]) {
      expect(isSlug(bad), JSON.stringify(bad)).toBe(false);
    }
  });
});
