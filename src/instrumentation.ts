/**
 * Tareas periódicas del servidor. Hoy: cancelar los pedidos impagos vencidos.
 * Corre en un solo proceso (un contenedor de la app); si se escala a varios, mover a un cron externo.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { startExpiryJob } = await import("@/lib/orders/expiry-job");
  startExpiryJob();
}
