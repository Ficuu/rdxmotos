import { randomBytes } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";
import { fromCents } from "@/lib/money";
import { calculateTotals } from "@/lib/pricing/cart-totals";
import {
  loadActivePromotions,
  loadSettings,
  loadVariants,
  promotionIdsOf,
  toPricingSettings,
  unitPriceOf,
  variantLabel,
} from "@/lib/pricing/load";
import { OrderError } from "@/lib/orders/errors";
import type { CheckoutInput } from "@/lib/validation/checkout";

export interface Agency {
  id: string;
  name: string;
  address: string;
}

export interface CreateOrderDeps {
  now?: Date;
  /** Busca la sucursal de Correo elegida. Se llama antes de abrir la transacción. */
  resolveAgency?: (agencyId: string, provinceCode: string) => Promise<Agency | null>;
}

export interface CreatedOrder {
  id: string;
  number: number;
  publicToken: string;
  total: string;
}

export function generatePublicToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Une líneas repetidas de la misma variante. */
function mergeItems(items: CheckoutInput["items"]): Map<string, number> {
  const merged = new Map<string, number>();
  for (const item of items) merged.set(item.variantId, (merged.get(item.variantId) ?? 0) + item.quantity);
  return merged;
}

/**
 * Crea el pedido en PENDING_PAYMENT. Recalcula todo en el servidor: precios, stock, promociones,
 * descuento por medio de pago y envío. No descuenta stock (eso pasa al marcarlo PAID), pero
 * rechaza el pedido si alguna variante no tiene stock suficiente en este momento.
 */
export async function createOrder(client: PrismaClient, input: CheckoutInput, deps: CreateOrderDeps = {}): Promise<CreatedOrder> {
  const now = deps.now ?? new Date();
  const { delivery, paymentMethod } = input;

  let agency: Agency | null = null;
  if (delivery.method === "BRANCH") {
    agency = (await deps.resolveAgency?.(delivery.agencyId, delivery.provinceCode)) ?? null;
    if (!agency) throw new OrderError("La sucursal elegida no está disponible. Elegí otra.", "AGENCY_NOT_FOUND");
  }

  return client.$transaction(async (tx) => {
    const settings = await loadSettings(tx);

    const pickupAvailable = Boolean(settings?.pickupEnabled && settings.pickupAddress?.trim());
    if (delivery.method === "PICKUP" && !pickupAvailable) {
      throw new OrderError("El retiro en el local no está disponible.", "DELIVERY_NOT_AVAILABLE");
    }
    if (paymentMethod === "CASH") {
      if (!settings?.cashEnabled || !pickupAvailable) {
        throw new OrderError("El pago en efectivo no está disponible.", "PAYMENT_NOT_AVAILABLE");
      }
      if (delivery.method !== "PICKUP") {
        throw new OrderError("El pago en efectivo es solo con retiro en el local.", "PAYMENT_NOT_AVAILABLE");
      }
    }

    const quantities = mergeItems(input.items);
    const variants = await loadVariants(tx, [...quantities.keys()]);

    const unavailable: string[] = [];
    const noStock: string[] = [];
    for (const [variantId, quantity] of quantities) {
      const v = variants.get(variantId);
      if (!v || !v.active || !v.product.active) {
        unavailable.push(v ? variantLabel(v, v.product.name) : variantId);
      } else if (v.stock < quantity) {
        noStock.push(`${variantLabel(v, v.product.name)} (disponibles: ${Math.max(v.stock, 0)})`);
      }
    }
    if (unavailable.length) {
      throw new OrderError("Algunos productos ya no están disponibles.", "UNAVAILABLE", unavailable);
    }
    if (noStock.length) {
      throw new OrderError("No hay stock suficiente de algunos productos.", "INSUFFICIENT_STOCK", noStock);
    }

    const promotions = await loadActivePromotions(tx, now);
    const entries = [...quantities.entries()];
    const totals = calculateTotals({
      lines: entries.map(([variantId, quantity]) => {
        const v = variants.get(variantId)!;
        return { variantId, quantity, unitPrice: unitPriceOf(v), promotionIds: promotionIdsOf(v) };
      }),
      promotions,
      settings: toPricingSettings(settings),
      delivery: delivery.method,
      paymentMethod,
      now,
    });

    const expiryHours = settings?.unpaidOrderExpiryHours ?? null;
    const order = await tx.order.create({
      data: {
        publicToken: generatePublicToken(),
        customerName: input.customer.name,
        customerEmail: input.customer.email.toLowerCase(),
        customerPhone: input.customer.phone,
        customerDni: input.customer.dni ?? null,
        deliveryMethod: delivery.method,
        ...(delivery.method === "HOME" && {
          street: delivery.street,
          streetNumber: delivery.streetNumber,
          floor: delivery.floor ?? null,
          apartment: delivery.apartment ?? null,
          city: delivery.city,
          provinceCode: delivery.provinceCode,
          postalCode: delivery.postalCode,
        }),
        ...(delivery.method === "BRANCH" &&
          agency && {
            provinceCode: delivery.provinceCode,
            agencyId: agency.id,
            agencyName: agency.name,
            agencyAddress: agency.address,
          }),
        paymentMethod,
        subtotal: fromCents(totals.subtotal),
        promotionDiscount: fromCents(totals.promotionDiscount),
        paymentDiscountPercent: totals.paymentDiscountPercent.toFixed(2),
        paymentDiscount: fromCents(totals.paymentDiscount),
        shippingCost: fromCents(totals.shippingCost),
        total: fromCents(totals.total),
        appliedPromotions: totals.appliedPromotions.map((p) => ({ ...p, amount: fromCents(p.amount) })),
        customerNotes: input.customerNotes ?? null,
        expiresAt: expiryHours ? new Date(now.getTime() + expiryHours * 3_600_000) : null,
        createdAt: now,
        items: {
          create: totals.lines.map((line) => {
            const v = variants.get(line.variantId)!;
            return {
              productId: v.productId,
              variantId: v.id,
              productName: v.product.name,
              color: v.color,
              size: v.size,
              sku: v.sku,
              unitPrice: fromCents(line.unitPrice),
              quantity: line.quantity,
              discount: fromCents(line.discount),
              lineTotal: fromCents(line.total),
            };
          }),
        },
        statusHistory: { create: { toStatus: "PENDING_PAYMENT", note: "Pedido creado", createdAt: now } },
      },
      select: { id: true, number: true, publicToken: true, total: true },
    });

    return { ...order, total: order.total.toString() };
  });
}
