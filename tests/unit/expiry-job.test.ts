import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const cancelExpiredOrders = vi.fn(async () => 0);
vi.mock("@/lib/db", () => ({ db: () => ({}) }));
vi.mock("@/lib/orders/expire", () => ({ cancelExpiredOrders }));

describe("tarea de vencimiento de impagos", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv("DATABASE_URL", "postgresql://localhost/test");
    cancelExpiredOrders.mockClear();
    delete (globalThis as { __rdxExpiryJob?: unknown }).__rdxExpiryJob;
    vi.resetModules();
  });
  afterEach(() => {
    const timer = (globalThis as { __rdxExpiryJob?: NodeJS.Timeout }).__rdxExpiryJob;
    if (timer) clearInterval(timer);
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("corre sola al arrancar el servidor y después cada 10 minutos, sin que nadie abra el panel", async () => {
    const { startExpiryJob } = await import("@/lib/orders/expiry-job");
    startExpiryJob();
    expect(cancelExpiredOrders).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(cancelExpiredOrders).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(cancelExpiredOrders).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(20 * 60_000);
    expect(cancelExpiredOrders).toHaveBeenCalledTimes(4);
  });

  it("no arranca dos veces y sigue andando si una corrida falla", async () => {
    const { startExpiryJob } = await import("@/lib/orders/expiry-job");
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    cancelExpiredOrders.mockRejectedValueOnce(new Error("base caída"));
    startExpiryJob();
    startExpiryJob();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(cancelExpiredOrders).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(cancelExpiredOrders).toHaveBeenCalledTimes(2);
    error.mockRestore();
  });
});
