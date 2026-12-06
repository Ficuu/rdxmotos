import { z } from "zod";
import { PROVINCE_CODES } from "@/lib/provinces";

export const text = (min: number, max: number) =>
  z
    .string({ error: "Completá este campo" })
    .trim()
    .min(min, min <= 1 ? "Completá este campo" : `Tiene que tener al menos ${min} caracteres`)
    .max(max, `Hasta ${max} caracteres`);
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Hasta ${max} caracteres`)
    .optional()
    .transform((v) => (v ? v : undefined));

export const checkoutItemSchema = z.object({
  variantId: text(1, 40),
  quantity: z.number().int().min(1).max(20),
});

const homeDelivery = z.object({
  method: z.literal("HOME"),
  street: text(2, 120),
  streetNumber: text(1, 10),
  floor: optionalText(10),
  apartment: optionalText(10),
  city: text(2, 80),
  provinceCode: z.enum(PROVINCE_CODES, { error: "Elegí una provincia" }),
  postalCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^([A-Z]\d{4}[A-Z]{3}|\d{4})$/, "Código postal inválido"),
});

const branchDelivery = z.object({
  method: z.literal("BRANCH"),
  provinceCode: z.enum(PROVINCE_CODES, { error: "Elegí una provincia" }),
  agencyId: text(1, 40),
});

const pickupDelivery = z.object({ method: z.literal("PICKUP") });

export const checkoutSchema = z.object({
  customer: z.object({
    name: text(3, 120),
    email: z.email("Email inválido").max(200),
    phone: z
      .string()
      .trim()
      .regex(/^[0-9+()\-\s]{8,20}$/, "Teléfono inválido"),
    dni: z
      .string()
      .trim()
      .regex(/^(\d{7,8})?$/, "DNI inválido")
      .optional()
      .transform((v) => (v ? v : undefined)),
  }),
  delivery: z.discriminatedUnion("method", [homeDelivery, branchDelivery, pickupDelivery]),
  paymentMethod: z.enum(["TRANSFER", "CASH"]),
  items: z.array(checkoutItemSchema).min(1, "El carrito está vacío").max(50),
  customerNotes: optionalText(500),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;
