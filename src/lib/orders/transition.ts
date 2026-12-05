import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { OrderError } from "@/lib/orders/errors";
import { assertTransition, stockEffect, type OrderStatus, type PaymentMethod } from "@/lib/orders/state-machine";

type Tx = Prisma.TransactionClient;

export interface TransitionOptions {
  /** Null cuando el cambio lo hace el sistema (por ejemplo, vencimiento). */
  adminUserId?: string | null;
  note?: string;
  now?: Date;
}

function sumByVariant(items: { variantId: string | null; quantity: number; productName: string; color: string | null; size: string | null }[]) {
  const byVariant = new Map<string, { quantity: number; label: string }>();
  const orphan: string[] = [];
  for (const item of items) {
    const label = [item.productName, item.color, item.size].filter(Boolean).join(" · ");
    if (!item.variantId) {
      orphan.push(label);
      continue;
    }
    const prev = byVariant.get(item.variantId);
    byVariant.set(item.variantId, { quantity: (prev?.quantity ?? 0) + item.quantity, label });
  }
  return { byVariant, orphan };
}

/**
 * Cambia el estado dentro de una transacción existente: valida la transición, descuenta o repone
 * stock y registra el historial. Si el stock no alcanza, lanza un error y la transacción se revierte.
 */
export async function applyTransition(tx: Tx, orderId: string, to: OrderStatus, opts: TransitionOptions = {}): Promise<void> {
  const now = opts.now ?? new Date();
  const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order) throw new OrderError("Pedido inexistente.", "NOT_FOUND");
  assertTransition(order, to);

  // Bloqueo optimista: si otro proceso cambió el estado mientras tanto, no se pisa.
  const updated = await tx.order.updateMany({
    where: { id: orderId, status: order.status },
    data: {
      status: to,
      ...(to === "PAID" && { paidAt: now }),
      ...(to === "CANCELLED" && { cancelledAt: now }),
    },
  });
  if (updated.count !== 1) {
    throw new OrderError("El pedido cambió mientras se procesaba. Volvé a intentar.", "CONCURRENT_UPDATE");
  }

  const effect = stockEffect(order.status, to);
  if (effect !== "none") {
    const { byVariant, orphan } = sumByVariant(order.items);
    if (effect === "decrement") {
      const missing = [...orphan.map((l) => `${l} (producto eliminado)`)];
      for (const [variantId, { quantity, label }] of byVariant) {
        const r = await tx.productVariant.updateMany({
          where: { id: variantId, stock: { gte: quantity } },
          data: { stock: { decrement: quantity } },
        });
        if (r.count === 0) missing.push(label);
      }
      if (missing.length) {
        throw new OrderError("No hay stock suficiente para confirmar el pago.", "INSUFFICIENT_STOCK", missing);
      }
    } else {
      for (const [variantId, { quantity }] of byVariant) {
        await tx.productVariant.updateMany({ where: { id: variantId }, data: { stock: { increment: quantity } } });
      }
    }
  }

  await tx.orderStatusHistory.create({
    data: {
      orderId,
      fromStatus: order.status,
      toStatus: to,
      note: opts.note ?? null,
      adminUserId: opts.adminUserId ?? null,
      createdAt: now,
    },
  });
}

export async function transitionOrder(client: PrismaClient, orderId: string, to: OrderStatus, opts: TransitionOptions = {}): Promise<void> {
  await client.$transaction((tx) => applyTransition(tx, orderId, to, opts));
}

export interface PaymentInput {
  method?: PaymentMethod;
  /** En pesos, como string decimal. Por defecto, el total del pedido. */
  amount?: string;
  reference?: string;
  note?: string;
}

async function recordPayment(tx: Tx, orderId: string, payment: PaymentInput, opts: TransitionOptions): Promise<void> {
  const order = await tx.order.findUnique({ where: { id: orderId }, select: { paymentMethod: true, total: true } });
  if (!order) throw new OrderError("Pedido inexistente.", "NOT_FOUND");
  await applyTransition(tx, orderId, "PAID", { ...opts, note: opts.note ?? "Pago confirmado" });
  await tx.payment.create({
    data: {
      orderId,
      method: payment.method ?? order.paymentMethod,
      amount: payment.amount ?? order.total,
      reference: payment.reference ?? null,
      note: payment.note ?? null,
      adminUserId: opts.adminUserId ?? null,
      receivedAt: opts.now ?? new Date(),
    },
  });
}

/** Confirma el pago (transferencia o efectivo): registra el pago y pasa el pedido a PAID. */
export async function confirmPayment(client: PrismaClient, orderId: string, payment: PaymentInput = {}, opts: TransitionOptions = {}): Promise<void> {
  await client.$transaction((tx) => recordPayment(tx, orderId, payment, opts));
}

/** Retiro en el local pagado en efectivo: cobro y entrega en el mismo momento. */
export async function collectCashAndDeliver(client: PrismaClient, orderId: string, payment: PaymentInput = {}, opts: TransitionOptions = {}): Promise<void> {
  await client.$transaction(async (tx) => {
    await recordPayment(tx, orderId, { ...payment, method: "CASH" }, { ...opts, note: "Cobrado en efectivo al retirar" });
    await applyTransition(tx, orderId, "DELIVERED", { ...opts, note: opts.note ?? "Retirado en el local" });
  });
}
