import Link from "next/link";
import type { Metadata } from "next";
import type { Prisma } from "@/generated/prisma/client";
import { firstParam } from "@/components/store/pagination";
import { requireAdmin } from "@/lib/auth/admin";
import { formatDateTime } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatARS, toCents } from "@/lib/money";
import { DELIVERY_SHORT_LABELS, PAYMENT_LABELS } from "@/lib/orders/labels";
import { formatOrderNumber, ORDER_STATUS_LABELS, parseOrderNumber, type OrderStatus } from "@/lib/orders/state-machine";
import { Empty, PageHeader, Pagination, pageNumber, StatusBadge } from "../_components/ui";

export const metadata: Metadata = { title: "Pedidos" };

const PAGE_SIZE = 30;
const STATUSES = Object.keys(ORDER_STATUS_LABELS) as OrderStatus[];


export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ estado?: string; q?: string | string[]; pagina?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const status = STATUSES.includes(sp.estado as OrderStatus) ? (sp.estado as OrderStatus) : undefined;
  // Un parámetro repetido llega como lista: se usa el primero.
  const q = firstParam(sp.q)?.trim().slice(0, 100) || undefined;
  const page = pageNumber(sp.pagina);

  const where: Prisma.OrderWhereInput = { ...(status && { status }) };
  if (q) {
    const number = parseOrderNumber(q);
    const text = { contains: q, mode: "insensitive" as const };
    // El teléfono se guarda como lo escribió el comprador: se compara solo por dígitos.
    const digits = q.replace(/\D/g, "");
    const byPhone =
      digits.length >= 4
        ? await db().$queryRaw<{ id: string }[]>`SELECT id FROM orders WHERE regexp_replace(customer_phone, '[^0-9]', '', 'g') LIKE ${`%${digits}%`}`
        : [];
    where.OR = [
      ...(number !== null ? [{ number }] : []),
      { customerName: text },
      { customerEmail: text },
      { customerPhone: text },
      ...(byPhone.length ? [{ id: { in: byPhone.map((o) => o.id) } }] : []),
      { shipment: { trackingNumber: { equals: q.toUpperCase() } } },
    ];
  }

  const [orders, total, counts] = await Promise.all([
    db().order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        number: true,
        status: true,
        customerName: true,
        deliveryMethod: true,
        paymentMethod: true,
        total: true,
        createdAt: true,
        _count: { select: { items: true } },
      },
    }),
    db().order.count({ where }),
    db().order.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const countBy = new Map(counts.map((c) => [c.status, c._count._all]));
  const all = counts.reduce((sum, c) => sum + c._count._all, 0);
  const chipHref = (s?: OrderStatus) => {
    const p = new URLSearchParams();
    if (s) p.set("estado", s);
    if (q) p.set("q", q);
    return `?${p}`;
  };

  return (
    <>
      <PageHeader title="Pedidos" />
      <nav className="chips" aria-label="Filtrar por estado">
        <Link className="chip" href={chipHref()} aria-current={!status}>
          Todos <span>{all}</span>
        </Link>
        {STATUSES.map((s) => (
          <Link key={s} className="chip" href={chipHref(s)} aria-current={status === s}>
            {ORDER_STATUS_LABELS[s]} <span>{countBy.get(s) ?? 0}</span>
          </Link>
        ))}
      </nav>
      <form className="toolbar" role="search">
        {status && <input type="hidden" name="estado" value={status} />}
        <div className="field">
          <label htmlFor="q" className="visually-hidden">
            Buscar
          </label>
          <input id="q" name="q" className="input" defaultValue={q} placeholder="Número, nombre, email, teléfono o seguimiento" />
        </div>
        <button type="submit" className="btn btn-secondary">
          Buscar
        </button>
        {q && (
          <Link className="btn btn-link" href={chipHref(status)}>
            Limpiar
          </Link>
        )}
      </form>

      {orders.length === 0 ? (
        <Empty>No hay pedidos{q || status ? " con ese filtro" : " todavía"}.</Empty>
      ) : (
        <div className="card table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Pedido</th>
                <th>Fecha</th>
                <th>Cliente</th>
                <th>Entrega</th>
                <th>Pago</th>
                <th className="num">Total</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td className="nowrap">
                    <Link href={`/admin/pedidos/${o.id}`}>
                      <strong>{formatOrderNumber(o.number)}</strong>
                    </Link>
                  </td>
                  <td className="nowrap">{formatDateTime(o.createdAt)}</td>
                  <td>{o.customerName}</td>
                  <td>{DELIVERY_SHORT_LABELS[o.deliveryMethod]}</td>
                  <td>{PAYMENT_LABELS[o.paymentMethod]}</td>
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
      <Pagination page={page} pages={Math.ceil(total / PAGE_SIZE)} params={{ estado: status, q }} />
    </>
  );
}
