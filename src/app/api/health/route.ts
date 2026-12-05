import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Para el healthcheck del contenedor: responde 200 si la base contesta. */
export async function GET(): Promise<Response> {
  try {
    await db().$queryRaw`SELECT 1`;
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
