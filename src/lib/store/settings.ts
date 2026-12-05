import { z } from "zod";
import type { StoreSettingsRow } from "@/lib/pricing/load";
import { toCents, type Cents } from "@/lib/money";

export const benefitSchema = z.object({
  title: z.string().trim().min(1).max(60),
  text: z.string().trim().max(140).default(""),
});
export const benefitsSchema = z.array(benefitSchema).max(4);
export type Benefit = z.infer<typeof benefitSchema>;

/** Datos de la tienda que se pueden mostrar al público. */
export interface PublicSettings {
  storeName: string;
  promoBarText: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  instagram: string | null;
  facebook: string | null;
  city: string | null;
  benefits: Benefit[];
  shippingCost: Cents;
  freeShippingThreshold: Cents | null;
  transferDiscountPercent: number | null;
  cashDiscountPercent: number | null;
  pickup: { address: string; hours: string | null; instructions: string | null } | null;
  cashEnabled: boolean;
  bank: { name: string | null; cbu: string | null; alias: string | null; holder: string | null; taxId: string | null };
}

function defaultBenefits(cash: boolean): Benefit[] {
  return [
    { title: "Envíos a todo el país", text: "A domicilio o a sucursal de Correo Argentino" },
    { title: "Pagá con transferencia", text: cash ? "O en efectivo al retirar en el local" : "Te pasamos los datos al confirmar el pedido" },
    { title: "Comprá con seguridad", text: "Tus datos siempre protegidos" },
  ];
}

export function toPublicSettings(s: StoreSettingsRow | null): PublicSettings {
  const pickupAvailable = Boolean(s?.pickupEnabled && s.pickupAddress?.trim());
  const cashEnabled = Boolean(s?.cashEnabled && pickupAvailable);
  const parsedBenefits = benefitsSchema.safeParse(s?.benefits);
  const benefits = parsedBenefits.success && parsedBenefits.data.length ? parsedBenefits.data : defaultBenefits(cashEnabled);
  const percent = (enabled: boolean | undefined, value: { toString(): string } | undefined) => {
    const n = value === undefined ? 0 : Number(value.toString());
    return enabled && n > 0 ? n : null;
  };
  return {
    storeName: s?.storeName || "RDX Motos",
    promoBarText: s?.promoBarText ?? null,
    phone: s?.phone ?? null,
    whatsapp: s?.whatsapp ?? null,
    email: s?.email ?? null,
    instagram: s?.instagram ?? null,
    facebook: s?.facebook ?? null,
    city: s?.city ?? null,
    benefits,
    shippingCost: s ? toCents(s.shippingCost) : 0,
    freeShippingThreshold: s?.freeShippingThreshold ? toCents(s.freeShippingThreshold) : null,
    transferDiscountPercent: percent(s?.transferDiscountEnabled, s?.transferDiscountPercent),
    cashDiscountPercent: cashEnabled ? percent(s?.cashDiscountEnabled, s?.cashDiscountPercent) : null,
    pickup: pickupAvailable ? { address: s!.pickupAddress!.trim(), hours: s!.pickupHours, instructions: s!.pickupInstructions } : null,
    cashEnabled,
    bank: { name: s?.bankName ?? null, cbu: s?.bankCbu ?? null, alias: s?.bankAlias ?? null, holder: s?.bankHolder ?? null, taxId: s?.bankHolderTaxId ?? null },
  };
}

/** Link de WhatsApp con un mensaje precargado. */
export function whatsappLink(number: string | null, text?: string): string | null {
  if (!number) return null;
  const digits = number.replace(/\D/g, "");
  if (!digits) return null;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
