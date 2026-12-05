import type { PrismaClient } from "@/generated/prisma/client";
import { OrderError } from "@/lib/orders/errors";
import { InvalidTransitionError } from "@/lib/orders/state-machine";
import { transitionOrder } from "@/lib/orders/transition";

/**
 * Cancela los pedidos impagos cuyo vencimiento ya pasó. Si un pedido se pagó mientras tanto,
 * la transición se rechaza y se saltea. Devuelve cuántos se cancelaron.
 */
export async function cancelExpiredOrders(client: PrismaClient, now: Date = new Date()): Promise<number> {
  const expired = await client.order.findMany({
    where: { status: "PENDING_PAYMENT", expiresAt: { lte: now } },
    select: { id: true },
    orderBy: { expiresAt: "asc" },
    take: 200,
  });
  let cancelled = 0;
  for (const { id } of expired) {
    try {
      await transitionOrder(client, id, "CANCELLED", { now, note: "Cancelado automáticamente por falta de pago" });
      cancelled++;
    } catch (err) {
      if (err instanceof InvalidTransitionError || (err instanceof OrderError && err.code === "CONCURRENT_UPDATE")) continue;
      throw err;
    }
  }
  return cancelled;
}
