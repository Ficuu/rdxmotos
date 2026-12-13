import Link from "next/link";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/admin";
import { formatDateTime } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatARS, toCents } from "@/lib/money";
import { DELIVERY_SHORT_LABELS } from "@/lib/orders/labels";
import { PRIVACY_SLUG } from "@/lib/store/pages";
import { formatOrderNumber, ORDER_STATUS_LABELS, type OrderStatus } from "@/lib/orders/state-machine";
import { Empty, PageHeader, StatusBadge } from "./_components/ui";

export const metadata: Metadata = { title: "Resumen" };

/** Estados que piden una acción del local. */
const TODO: { status: OrderStatus; hint: string }[] = [
  { status: "PENDING_PAYMENT", hint: "Esperando transferencia o retiro" },
  { status: "PAID", hint: "Para preparar" },
  { status: "PREPARING", hint: "Para despachar o entregar" },
  { status: "SHIPPED", hint: "En viaje" },
];

function loadDashboard(now: Date) {
  const since = new Date(now.getTime() - 30 * 86_400_000);
  return Promise.all([
    db().order.groupBy({ by: ["status"], _count: { _all: true } }),
    db().order.findMany({
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, number: true, status: true, customerName: true, deliveryMethod: true, total: true, createdAt: true },
    }),
    db().order.aggregate({
      where: { paidAt: { gte: since }, status: { not: "CANCELLED" } },
      _sum: { total: true },
      _count: { _all: true },
    }),
    db().productVariant.findMany({
      where: { active: true, stock: { lte: 2 }, product: { active: true } },
      orderBy: [{ stock: "asc" }],
      take: 10,
      include: { product: { select: { id: true, name: true } } },
    }),
    db().withdrawalRequest.count({ where: { status: "RECEIVED" } }),
    db().page.findUnique({ where: { slug: PRIVACY_SLUG }, select: { id: true, published: true } }),
  ]);
}

export default async function DashboardPage() {
  await requireAdmin();
  const [counts, recent, sales, lowStock, openWithdrawals, privacyPage] = await loadDashboard(new Date());
  const countBy = new Map(counts.map((c) => [c.status, c._count._all]));

  return (
    <>
      <PageHeader title="Resumen" />
      {!privacyPage?.published && (
        <div className="alert alert-warning">
          La política de privacidad no está publicada. Completá los datos marcados y publicala desde{" "}
          <Link href={privacyPage ? `/admin/paginas/${privacyPage.id}` : "/admin/paginas/nueva"}>Páginas</Link>.
        </div>
      )}
      <div className="stats">
        {TODO.map(({ status, hint }) => (
          <Link key={status} className="stat card" href={`/admin/pedidos?estado=${status}`}>
            <span>{ORDER_STATUS_LABELS[status]}</span>
            <strong>{countBy.get(status) ?? 0}</strong>
            <small className="muted">{hint}</small>
          </Link>
        ))}
        <Link className="stat card" href="/admin/arrepentimientos?estado=RECEIVED">
          <span>Arrepentimientos</span>
          <strong>{openWithdrawals}</strong>
          <small className="muted">Sin resolver</small>
        </Link>
        <div className="stat card">
          <span>Vendido en 30 días</span>
          <strong>{formatARS(toCents(sales._sum.total ?? 0))}</strong>
          <small className="muted">
            {sales._count._all} {sales._count._all === 1 ? "pedido pagado" : "pedidos pagados"}
          </small>
        </div>
      </div>

      {/* Los últimos pedidos van a todo el ancho: la tabla tiene seis columnas y en dos columnas se cortaba. */}
      <div className="stack">
        <section className="card">
          <h2>Últimos pedidos</h2>
          {recent.length === 0 ? (
            <Empty>Todavía no hay pedidos.</Empty>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Pedido</th>
                    <th>Fecha</th>
                    <th>Cliente</th>
                    <th>Entrega</th>
                    <th className="num">Total</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((o) => (
                    <tr key={o.id}>
                      <td className="nowrap">
                        <Link href={`/admin/pedidos/${o.id}`}>
                          <strong>{formatOrderNumber(o.number)}</strong>
                        </Link>
                      </td>
                      <td className="nowrap">{formatDateTime(o.createdAt)}</td>
                      <td>{o.customerName}</td>
                      <td>{DELIVERY_SHORT_LABELS[o.deliveryMethod]}</td>
                      <td className="num">{formatARS(toCents(o.total))}</td>
                      <td>
                        <StatusBadge status={o.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className="card">
          <h2>Stock bajo</h2>
          {lowStock.length === 0 ? (
            <Empty>Ninguna variante con 2 unidades o menos.</Empty>
          ) : (
            <ul className="plain-list">
              {lowStock.map((v) => (
                <li key={v.id}>
                  <Link href={`/admin/productos/${v.product.id}#variantes`}>{v.product.name}</Link>
                  <span className="muted small"> {[v.color, v.size].filter(Boolean).join(" · ")}</span>
                  <strong className={v.stock === 0 ? "text-danger" : undefined}> — {v.stock === 0 ? "Sin stock" : `${v.stock} u.`}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
