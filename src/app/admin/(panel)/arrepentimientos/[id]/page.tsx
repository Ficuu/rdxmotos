import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { TextAreaField } from "@/components/ui/field";
import { isId } from "@/lib/admin/parse";
import { requireAdmin } from "@/lib/auth/admin";
import { formatDateTime } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatOrderNumber, ORDER_STATUS_LABELS } from "@/lib/orders/state-machine";
import { WITHDRAWAL_STATUS_LABELS } from "@/lib/withdrawal/withdrawal";
import { PageHeader } from "../../_components/ui";
import { resolveWithdrawalAction } from "../actions";

type Params = { params: Promise<{ id: string }> };

const DAY_MS = 86_400_000;

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  await requireAdmin();
  const { id } = await params;
  if (!isId(id)) return {};
  const request = await db().withdrawalRequest.findUnique({ where: { id }, select: { code: true } });
  return { title: request?.code ?? "Arrepentimiento" };
}

export default async function WithdrawalPage({ params }: Params) {
  await requireAdmin();
  const { id } = await params;
  if (!isId(id)) notFound();
  const request = await db().withdrawalRequest.findUnique({
    where: { id },
    include: {
      order: { select: { id: true, number: true, status: true, createdAt: true, paidAt: true } },
      resolvedBy: { select: { name: true, username: true } },
    },
  });
  if (!request) notFound();
  const daysSinceOrder = request.order ? Math.floor((request.createdAt.getTime() - request.order.createdAt.getTime()) / DAY_MS) : null;

  return (
    <>
      <PageHeader
        title={request.code}
        crumbs={[{ href: "/admin/arrepentimientos", label: "Arrepentimientos" }]}
        actions={<span className={`status status-withdrawal-${request.status}`}>{WITHDRAWAL_STATUS_LABELS[request.status]}</span>}
      />
      <p className="muted">Recibida el {formatDateTime(request.createdAt)}</p>

      <div className="admin-grid">
        <div className="stack">
          <section className="card">
            <h2>Comprador</h2>
            <dl className="dl">
              <dt>Nombre</dt>
              <dd>{request.customerName}</dd>
              <dt>Email</dt>
              <dd>
                <a href={`mailto:${request.customerEmail}`}>{request.customerEmail}</a>
              </dd>
              <dt>Teléfono</dt>
              <dd>{request.customerPhone ?? <span className="muted">—</span>}</dd>
              <dt>Comentario</dt>
              <dd className="pre-wrap">{request.comment ?? <span className="muted">—</span>}</dd>
            </dl>
          </section>

          <section className="card">
            <h2>Resolución</h2>
            {request.status === "RESOLVED" ? (
              <dl className="dl">
                <dt>Resuelta</dt>
                <dd>
                  {request.resolvedAt && formatDateTime(request.resolvedAt)}
                  {request.resolvedBy && ` por ${request.resolvedBy.name ?? request.resolvedBy.username}`}
                </dd>
                <dt>Nota</dt>
                <dd className="pre-wrap">{request.resolutionNote ?? <span className="muted">—</span>}</dd>
              </dl>
            ) : (
              <ActionForm action={resolveWithdrawalAction.bind(null, request.id)}>
                <p className="muted small">
                  Coordiná la devolución con el comprador. Los costos de devolución corren por cuenta del local. Cuando termine la gestión,
                  marcala como resuelta.
                </p>
                <TextAreaField label="Nota interna (opcional)" name="resolutionNote" rows={3} hint="Por ejemplo: producto recibido y reintegro hecho." />
                <SubmitButton className="btn btn-primary">Marcar como resuelta</SubmitButton>
              </ActionForm>
            )}
          </section>
        </div>

        <div className="stack">
          <section className="card">
            <h2>Pedido</h2>
            {request.order ? (
              <dl className="dl">
                <dt>Número</dt>
                <dd>
                  <Link href={`/admin/pedidos/${request.order.id}`}>{formatOrderNumber(request.order.number)}</Link>
                </dd>
                <dt>Estado</dt>
                <dd>{ORDER_STATUS_LABELS[request.order.status]}</dd>
                <dt>Fecha del pedido</dt>
                <dd>
                  {formatDateTime(request.order.createdAt)}
                  {daysSinceOrder !== null && <span className="muted"> · solicitud {daysSinceOrder} días después</span>}
                </dd>
              </dl>
            ) : (
              <p className="muted">
                {request.orderNumberInput
                  ? `El comprador indicó el pedido ${request.orderNumberInput}, pero no coincide con su email. Revisalo antes de responder.`
                  : "El comprador no indicó número de pedido. Buscalo por su email en Pedidos."}
              </p>
            )}
            <p className="muted small">
              El plazo legal es de 10 días corridos desde la entrega o la compra, lo que ocurra último. Para pedidos con envío, contá desde la
              fecha de entrega.
            </p>
          </section>
        </div>
      </div>
    </>
  );
}
