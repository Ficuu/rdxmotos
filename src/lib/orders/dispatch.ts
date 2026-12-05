import type { PrismaClient } from "@/generated/prisma/client";
import { OrderError } from "@/lib/orders/errors";
import { applyTransition, type TransitionOptions } from "@/lib/orders/transition";

/**
 * Despacho con número de seguimiento cargado a mano (sin alta por la API de Correo).
 * Crea el envío y pasa el pedido a SHIPPED en una sola transacción.
 */
export async function dispatchManually(client: PrismaClient, orderId: string, trackingNumber: string, opts: TransitionOptions = {}): Promise<void> {
  await client.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId }, include: { shipment: true } });
    if (!order) throw new OrderError("Pedido inexistente.", "NOT_FOUND");
    if (order.deliveryMethod === "PICKUP") throw new OrderError("Los pedidos con retiro en el local no se despachan.", "INVALID_INPUT");
    if (order.shipment && order.shipment.status !== "CANCELLED") {
      throw new OrderError("El pedido ya tiene un envío cargado.", "INVALID_INPUT");
    }
    const taken = await tx.shipment.findUnique({ where: { trackingNumber }, select: { orderId: true } });
    if (taken && taken.orderId !== orderId) {
      throw new OrderError("Ese número de seguimiento ya está cargado en otro pedido.", "INVALID_INPUT");
    }
    if (order.shipment) {
      await tx.shipment.update({
        where: { id: order.shipment.id },
        data: { trackingNumber, status: "CREATED", createdViaApi: false, cancelledAt: null, lastTrackingStatus: null, lastTrackingSyncAt: null },
      });
    } else {
      await tx.shipment.create({ data: { orderId, trackingNumber, createdViaApi: false } });
    }
    await applyTransition(tx, orderId, "SHIPPED", { ...opts, note: opts.note ?? `Despachado. Seguimiento ${trackingNumber}` });
  });
}
