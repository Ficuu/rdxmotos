import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { toCents } from "@/lib/money";
import type { DeliveryMethod, OrderStatus, PaymentMethod } from "@/lib/orders/state-machine";

const TOKEN = /^[A-Za-z0-9_-]{43}$/;

/**
 * Pedido para la página pública (link con token). No incluye datos personales:
 * ni nombre, ni email, ni teléfono, ni DNI, ni dirección.
 */
export const getPublicOrder = cache(async (token: string) => {
  if (!TOKEN.test(token)) return null;
  const o = await db().order.findUnique({
    where: { publicToken: token },
    select: {
      number: true,
      status: true,
      deliveryMethod: true,
      paymentMethod: true,
      agencyName: true,
      subtotal: true,
      promotionDiscount: true,
      paymentDiscountPercent: true,
      paymentDiscount: true,
      shippingCost: true,
      total: true,
      appliedPromotions: true,
      expiresAt: true,
      createdAt: true,
      items: { orderBy: { id: "asc" }, select: { id: true, productName: true, color: true, size: true, quantity: true, unitPrice: true, discount: true, lineTotal: true } },
      statusHistory: { orderBy: { createdAt: "asc" }, select: { toStatus: true, createdAt: true } },
      shipment: {
        select: {
          trackingNumber: true,
          status: true,
          lastTrackingStatus: true,
          events: { orderBy: { occurredAt: "desc" }, take: 50, select: { id: true, occurredAt: true, description: true, location: true } },
        },
      },
    },
  });
  if (!o) return null;
  const promotions = Array.isArray(o.appliedPromotions)
    ? o.appliedPromotions.flatMap((p) =>
        p && typeof p === "object" && !Array.isArray(p) && typeof p.name === "string" ? [{ name: p.name, amount: typeof p.amount === "string" || typeof p.amount === "number" ? toCents(p.amount) : 0 }] : [],
      )
    : [];
  return {
    number: o.number,
    status: o.status as OrderStatus,
    deliveryMethod: o.deliveryMethod as DeliveryMethod,
    paymentMethod: o.paymentMethod as PaymentMethod,
    agencyName: o.agencyName,
    subtotal: toCents(o.subtotal),
    promotionDiscount: toCents(o.promotionDiscount),
    paymentDiscountPercent: Number(o.paymentDiscountPercent.toString()),
    paymentDiscount: toCents(o.paymentDiscount),
    shippingCost: toCents(o.shippingCost),
    total: toCents(o.total),
    promotions,
    expiresAt: o.expiresAt,
    createdAt: o.createdAt,
    items: o.items.map((i) => ({
      id: i.id,
      name: i.productName,
      option: [i.color, i.size].filter(Boolean).join(" / "),
      quantity: i.quantity,
      unitPrice: toCents(i.unitPrice),
      discount: toCents(i.discount),
      total: toCents(i.lineTotal),
    })),
    history: o.statusHistory.map((h) => ({ status: h.toStatus as OrderStatus, at: h.createdAt })),
    shipment:
      o.shipment && o.shipment.status !== "CANCELLED"
        ? { trackingNumber: o.shipment.trackingNumber, lastStatus: o.shipment.lastTrackingStatus, events: o.shipment.events }
        : null,
  };
});

export type PublicOrder = NonNullable<Awaited<ReturnType<typeof getPublicOrder>>>;
