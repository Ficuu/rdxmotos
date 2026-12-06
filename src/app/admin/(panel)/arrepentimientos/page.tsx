import Link from "next/link";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/admin";
import { formatDateTime } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatOrderNumber } from "@/lib/orders/state-machine";
import { WITHDRAWAL_STATUS_LABELS } from "@/lib/withdrawal/withdrawal";
import type { WithdrawalStatus } from "@/generated/prisma/client";
import { Empty, PageHeader, Pagination, pageNumber } from "../_components/ui";

export const metadata: Metadata = { title: "Arrepentimientos" };

const PAGE_SIZE = 50;
const STATUSES = Object.keys(WITHDRAWAL_STATUS_LABELS) as WithdrawalStatus[];
const CHIP_LABELS: Record<WithdrawalStatus, string> = { RECEIVED: "Recibidas", RESOLVED: "Resueltas" };

export default async function WithdrawalsPage({ searchParams }: { searchParams: Promise<{ pagina?: string; estado?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const page = pageNumber(sp.pagina);
  const status = STATUSES.find((s) => s === sp.estado);
  const where = status ? { status } : {};
  const [requests, total, counts] = await Promise.all([
    db().withdrawalRequest.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { order: { select: { id: true, number: true } } },
    }),
    db().withdrawalRequest.count({ where }),
    db().withdrawalRequest.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const countBy = new Map(counts.map((c) => [c.status, c._count._all]));
  const all = counts.reduce((sum, c) => sum + c._count._all, 0);

  return (
    <>
      <PageHeader title="Solicitudes de arrepentimiento" />
      <p className="muted">
        Llegan desde el botón de arrepentimiento de la tienda. El comprador ya recibió su código en pantalla: contactalo para coordinar la
        devolución y marcá la solicitud como resuelta.
      </p>
      <nav className="chips" aria-label="Filtrar por estado">
        <Link className="chip" href="?" aria-current={!status}>
          Todas <span>{all}</span>
        </Link>
        {STATUSES.map((s) => (
          <Link key={s} className="chip" href={`?estado=${s}`} aria-current={status === s}>
            {CHIP_LABELS[s]} <span>{countBy.get(s) ?? 0}</span>
          </Link>
        ))}
      </nav>
      <section className="card">
        {requests.length === 0 ? (
          <Empty>No hay solicitudes{status ? " en este estado" : ""}.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Fecha</th>
                  <th>Nombre</th>
                  <th>Email</th>
                  <th>Pedido</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link href={`/admin/arrepentimientos/${r.id}`}>{r.code}</Link>
                    </td>
                    <td>{formatDateTime(r.createdAt)}</td>
                    <td>{r.customerName}</td>
                    <td>{r.customerEmail}</td>
                    <td>
                      {r.order ? (
                        <Link href={`/admin/pedidos/${r.order.id}`}>{formatOrderNumber(r.order.number)}</Link>
                      ) : (
                        <span className="muted">{r.orderNumberInput ? `${r.orderNumberInput} (sin vincular)` : "—"}</span>
                      )}
                    </td>
                    <td>
                      <span className={`status status-withdrawal-${r.status}`}>{WITHDRAWAL_STATUS_LABELS[r.status]}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <Pagination page={page} pages={Math.ceil(total / PAGE_SIZE)} params={{ estado: status }} />
    </>
  );
}
