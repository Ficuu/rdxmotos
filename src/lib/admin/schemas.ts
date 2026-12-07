import { z } from "zod";
import { fromDateTimeLocal } from "@/lib/dates";
import { PROVINCES } from "@/lib/provinces";
import {
  checkbox,
  hexColor,
  idField,
  intField,
  linkField,
  moneyField,
  optionalIdField,
  optionalIntField,
  optionalMoneyField,
  optionalString,
  percentField,
  requiredString,
  slugField,
} from "@/lib/admin/parse";

const optionalSlug = z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), slugField.optional());
const optionalId = optionalIdField;
const ids = z.array(idField).max(200);

// ───────── Catálogo ─────────

export const productSchema = z
  .object({
    name: requiredString(2, 120),
    slug: optionalSlug,
    description: optionalString(20_000),
    brandId: optionalId,
    price: moneyField,
    compareAtPrice: optionalMoneyField,
    active: checkbox,
    featured: checkbox,
    sortOrder: optionalIntField(-9999, 9999),
    weightGrams: optionalIntField(1, 100_000),
    lengthCm: optionalIntField(1, 300),
    widthCm: optionalIntField(1, 300),
    heightCm: optionalIntField(1, 300),
    categoryIds: ids,
    tagIds: ids,
  })
  .refine((p) => p.price > 0, { message: "El precio debe ser mayor a 0", path: ["price"] })
  .refine((p) => p.compareAtPrice === undefined || p.compareAtPrice > p.price, {
    message: "El precio anterior debe ser mayor al precio de lista",
    path: ["compareAtPrice"],
  });

/** Lista separada por comas → valores únicos, sin vacíos. */
const commaList = z.preprocess(
  (v) =>
    typeof v === "string"
      ? [...new Set(v.split(",").map((s) => s.trim()).filter(Boolean))]
      : v,
  z.array(z.string().max(40, "Máximo 40 caracteres por valor")).max(30, "Máximo 30 valores"),
);

export const variantGeneratorSchema = z.object({
  colors: commaList,
  sizes: commaList,
  stock: intField(0, 100_000),
});

export const variantRowSchema = z.object({
  sku: optionalString(60),
  stock: intField(0, 100_000),
  price: optionalMoneyField,
  active: checkbox,
  sortOrder: optionalIntField(-9999, 9999),
});

export const imageRowSchema = z.object({
  alt: optionalString(200),
  color: optionalString(40),
  sortOrder: optionalIntField(-9999, 9999),
});

export const categorySchema = z.object({
  name: requiredString(2, 80),
  slug: optionalSlug,
  description: optionalString(2000),
  parentId: optionalId,
  sortOrder: optionalIntField(-9999, 9999),
  active: checkbox,
});

export const brandSchema = z.object({
  name: requiredString(1, 80),
  slug: optionalSlug,
  active: checkbox,
});

export const tagSchema = z.object({
  label: requiredString(1, 40),
  type: z.enum(["BADGE", "PROMO"], { error: "Elegí un tipo" }),
  bgColor: hexColor,
  textColor: hexColor,
  promotionId: optionalId,
  sortOrder: optionalIntField(-9999, 9999),
  active: checkbox,
});

const dateTimeField = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
  z
    .string()
    .transform((v, ctx) => {
      const date = fromDateTimeLocal(v);
      if (!date) {
        ctx.addIssue({ code: "custom", message: "Fecha inválida" });
        return z.NEVER;
      }
      return date;
    })
    .optional(),
);

export const promotionBaseSchema = z
  .object({
    name: requiredString(2, 80),
    type: z.enum(["BUY_X_PAY_Y", "PERCENTAGE", "FREE_SHIPPING_OVER"], { error: "Elegí un tipo" }),
    scope: z.enum(["TAGGED", "ALL"]).default("TAGGED"),
    startsAt: dateTimeField,
    endsAt: dateTimeField,
    active: checkbox,
  })
  .refine((p) => !p.startsAt || !p.endsAt || p.endsAt > p.startsAt, {
    message: "La fecha de fin debe ser posterior al inicio",
    path: ["endsAt"],
  });

/** Campos de configuración según el tipo, tal como vienen del formulario. */
export const promotionConfigFields = {
  BUY_X_PAY_Y: z.object({ buy: intField(2, 20), pay: intField(1, 19) }),
  PERCENTAGE: z.object({ percent: percentField.refine((n) => n > 0, "Debe ser mayor a 0") }),
  FREE_SHIPPING_OVER: z.object({ minSubtotal: moneyField }),
} as const;

// ───────── Tienda ─────────

export const slideSchema = z.object({
  alt: requiredString(2, 200, "Describí la imagen"),
  linkUrl: linkField,
  sortOrder: optionalIntField(-9999, 9999),
  active: checkbox,
});

/** Marca de las plantillas para los datos que tiene que completar el local. */
export const PLACEHOLDER_MARK = "[COMPLETAR";

export const pageSchema = z
  .object({
    title: requiredString(2, 120),
    slug: optionalSlug,
    content: z.string().max(100_000),
    published: checkbox,
  })
  .refine((page) => !page.published || !page.content.includes(PLACEHOLDER_MARK), {
    path: ["content"],
    message: "Completá los datos marcados con [COMPLETAR …] antes de publicar.",
  });

const optionalEmail = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
  z.email("Email inválido").max(120).optional(),
);

const digits = (min: number, max: number, message: string) =>
  z.preprocess(
    (v) => (typeof v === "string" ? (v.replace(/\D/g, "") === "" ? undefined : v.replace(/\D/g, "")) : v),
    z.string().min(min, message).max(max, message).optional(),
  );

const provinceCodes = Object.keys(PROVINCES) as [string, ...string[]];

/** Remitente para Correo Argentino. Todos los campos son opcionales hasta que se use la integración. */
export const correoSenderSchema = z.object({
  name: optionalString(100),
  phone: digits(6, 20, "Teléfono inválido"),
  email: optionalEmail,
  street: optionalString(100),
  streetNumber: optionalString(10),
  floor: optionalString(10),
  apartment: optionalString(10),
  city: optionalString(80),
  provinceCode: z.preprocess((v) => (v === "" ? undefined : v), z.enum(provinceCodes).optional()),
  postalCode: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z
      .string()
      .trim()
      .regex(/^([A-Z]\d{4}[A-Z]{3}|\d{4})$/i, "Código postal inválido")
      .optional(),
  ),
});

export type CorreoSender = z.infer<typeof correoSenderSchema>;

export const settingsSchema = z
  .object({
    storeName: requiredString(2, 80),
    phone: optionalString(40),
    whatsapp: digits(8, 15, "Número inválido: código de país, área y número, sin + ni espacios"),
    email: optionalEmail,
    instagram: linkField,
    facebook: linkField,
    promoBarText: optionalString(200),
    city: optionalString(80),
    benefits: z
      .array(
        z.object({
          title: z.string().trim().max(60, "Hasta 60 caracteres"),
          text: z.string().trim().max(140, "Hasta 140 caracteres"),
        }),
      )
      .max(4)
      .default([])
      .superRefine((rows, ctx) => {
        rows.forEach((r, i) => {
          if (!r.title && r.text) ctx.addIssue({ code: "custom", path: [i, "title"], message: "Falta el título" });
        });
      })
      .transform((rows) => rows.filter((r) => r.title)),

    bankName: optionalString(80),
    bankCbu: digits(22, 22, "El CBU/CVU tiene 22 dígitos"),
    bankAlias: z.preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z
        .string()
        .trim()
        .regex(/^[A-Za-z0-9.-]{6,20}$/, "Alias inválido (6 a 20 letras, números, puntos o guiones)")
        .optional(),
    ),
    bankHolder: optionalString(100),
    bankHolderTaxId: digits(11, 11, "El CUIT/CUIL tiene 11 dígitos"),
    transferDiscountEnabled: checkbox,
    transferDiscountPercent: percentField,

    cashEnabled: checkbox,
    cashDiscountEnabled: checkbox,
    cashDiscountPercent: percentField,

    pickupEnabled: checkbox,
    pickupAddress: optionalString(200),
    pickupHours: optionalString(200),
    pickupInstructions: optionalString(1000),

    shippingCost: moneyField,
    freeShippingThreshold: optionalMoneyField,
    unpaidOrderExpiryHours: optionalIntField(1, 24 * 30),

    sender: correoSenderSchema,
  })
  .refine((s) => !s.cashEnabled || s.pickupEnabled, {
    message: "El efectivo solo se ofrece con retiro en el local: activá el retiro.",
    path: ["cashEnabled"],
  })
  .refine((s) => !s.pickupEnabled || Boolean(s.pickupAddress), {
    message: "Indicá la dirección de retiro",
    path: ["pickupAddress"],
  })
  .refine((s) => !s.transferDiscountEnabled || s.transferDiscountPercent > 0, {
    message: "Indicá el porcentaje",
    path: ["transferDiscountPercent"],
  })
  .refine((s) => !s.cashDiscountEnabled || s.cashDiscountPercent > 0, {
    message: "Indicá el porcentaje",
    path: ["cashDiscountPercent"],
  });

// ───────── Pedidos ─────────

export const confirmPaymentSchema = z.object({
  amount: optionalMoneyField,
  reference: optionalString(80),
  note: optionalString(500),
});

export const statusChangeSchema = z.object({
  to: z.enum(["PREPARING", "DELIVERED", "CANCELLED"], { error: "Estado inválido" }),
  note: optionalString(500),
});

export const manualDispatchSchema = z.object({
  trackingNumber: z
    .string({ error: "Obligatorio" })
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{8,30}$/, "Número de seguimiento inválido (8 a 30 letras y números)"),
  note: optionalString(500),
});

export const adminNotesSchema = z.object({ adminNotes: optionalString(5000) });


export const withdrawalResolutionSchema = z.object({ resolutionNote: optionalString(2000) });
