import { toCsv } from "@/lib/admin/csv";
import { getAdmin } from "@/lib/auth/admin";
import { formatDateTime } from "@/lib/dates";
import { db } from "@/lib/db";

/** Exporta los suscriptores activos del newsletter. */
export async function GET(): Promise<Response> {
  if (!(await getAdmin())) return new Response("No autorizado", { status: 401 });
  const subscribers = await db().newsletterSubscriber.findMany({
    where: { unsubscribedAt: null },
    orderBy: { createdAt: "asc" },
    select: { email: true, name: true, createdAt: true },
  });
  const csv = toCsv([["email", "nombre", "fecha_alta"], ...subscribers.map((s) => [s.email, s.name, formatDateTime(s.createdAt)])]);
  const date = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="suscriptores-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
