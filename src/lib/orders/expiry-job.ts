import { db } from "@/lib/db";
import { cancelExpiredOrders } from "@/lib/orders/expire";

const INTERVAL_MS = 10 * 60_000;

const state = globalThis as unknown as { __rdxExpiryJob?: NodeJS.Timeout };

/** Revisa cada 10 minutos los pedidos impagos vencidos. Idempotente: no arranca dos veces. */
export function startExpiryJob(): void {
  if (state.__rdxExpiryJob || !process.env.DATABASE_URL) return;
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      const cancelled = await cancelExpiredOrders(db());
      if (cancelled > 0) console.info(`Pedidos impagos cancelados por vencimiento: ${cancelled}`);
    } catch (error) {
      console.error("Error al cancelar pedidos vencidos", error);
    } finally {
      running = false;
    }
  };
  state.__rdxExpiryJob = setInterval(run, INTERVAL_MS);
  state.__rdxExpiryJob.unref();
  setTimeout(run, 30_000).unref();
}
