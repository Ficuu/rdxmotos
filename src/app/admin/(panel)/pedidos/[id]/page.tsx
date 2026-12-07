import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Fragment } from "react";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { TextAreaField, TextField } from "@/components/ui/field";
import { isId } from "@/lib/admin/parse";
import { requireAdmin } from "@/lib/auth/admin";
import { formatDateTime } from "@/lib/dates";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { formatARS, toCents } from "@/lib/money";
import { DELIVERY_LABELS, PAYMENT_LABELS } from "@/lib/orders/labels";
import { formatOrderNumber, nextStatuses, ORDER_STATUS_LABELS } from "@/lib/orders/state-machine";
import { PROVINCES } from "@/lib/provinces";
import { CopyButton } from "@/components/ui/copy-button";
import { PageHeader, StatusBadge } from "../../_components/ui";
import {
  changeStatusAction,
  collectCashAction,
  confirmPaymentAction,
  manualDispatchAction,
  updateAdminNotesAction,
} from "../actions";

type Params = { params: Promise<{ id: string }>; searchParams: Promise<{ hecho?: string }> };

const DONE_MESSAGES: Record<string, string> = {
  pago: "Pago confirmado. Se descontó el stock.",
  efectivo: "Cobrado en efectivo y entregado.",
  estado: "Estado actualizado.",
  despacho: "Pedido despachado.",
};

async function loadOrder(id: string) {
  return db().order.findUnique({
    where: { id },
    include: {
      items: { orderBy: { id: "asc" } },
      payments: { orderBy: { receivedAt: "asc" }, include: { adminUser: { select: { name: true, username: true } } } },
      statusHistory: { orderBy: { createdAt: "asc" }, include: { adminUser: { select: { name: true, username: true } } } },
      shipment: { include: { events: { orderBy: { occurredAt: "desc" }, take: 10 } } },
      withdrawalRequests: { orderBy: { createdAt: "desc" }, select: { id: true, code: true, status: true, createdAt: true } },
    },
  });
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  await requireAdmin();
  const { id } = await params;
  if (!isId(id)) return {};
  const order = await db().order.findUnique({ where: { id }, select: { number: true } });
  return { title: order ? formatOrderNumber(order.number) : "Pedido" };
}

const STATUS_BUTTONS = {
  PREPARING: { label: "Pasar a preparación", className: "btn btn-primary" },
  DELIVERED: { label: "Marcar como entregado", className: "btn btn-primary" },
} as const;

export default async function OrderPage({ params, searchParams }: Params) {
  await requireAdmin();
  const { id } = await params;
  if (!isId(id)) notFound();
  const { hecho } = await searchParams;
  const order = await loadOrder(id);
  if (!order) notFound();

  const money = (v: { toString(): string }) => formatARS(toCents(v));
  const next = nextStatuses(order);
  const isCashPickup = order.deliveryMethod === "PICKUP" && order.paymentMethod === "CASH";
  const ships = order.deliveryMethod !== "PICKUP";
  const trackingUrl = `${env().APP_URL}/seguimiento/${order.publicToken}`;
  const number = formatOrderNumber(order.number);
  const shareText = `Pedido ${number} de RDX Motos. Podés seguir el estado en ${trackingUrl}`;
  const applied = Array.isArray(order.appliedPromotions) ? (order.appliedPromotions as { id: string; name: string; amount: string }[]) : [];
  const who = (u: { name: string | null; username: string } | null) => (u ? (u.name ?? u.username) : "Sistema");

  return (
    <>
      <PageHeader
        title={number}
        crumbs={[{ href: "/admin/pedidos", label: "Pedidos" }]}
        actions={<StatusBadge status={order.status} />}
      />
      {hecho && Object.hasOwn(DONE_MESSAGES, hecho) && (
        <div className="alert alert-success" role="status">
          {DONE_MESSAGES[hecho]}
        </div>
      )}
      {order.withdrawalRequests.map((w) => (
        <div key={w.id} className={`alert ${w.status === "RECEIVED" ? "alert-warning" : "alert-info"}`}>
          {w.status === "RECEIVED" ? "El comprador pidió arrepentirse de esta compra" : "Solicitud de arrepentimiento resuelta"} el{" "}
          {formatDateTime(w.createdAt)}: <Link href={`/admin/arrepentimientos/${w.id}`}>{w.code}</Link>.
        </div>
      ))}
      <p className="muted">
        Creado el {formatDateTime(order.createdAt)}
        {order.status === "PENDING_PAYMENT" && order.expiresAt && <> · vence el {formatDateTime(order.expiresAt)} si no se paga</>}
      </p>

      <div className="admin-grid">
        <div className="stack">
          <section className="card">
            <h2>Productos</h2>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th className="num">Cant.</th>
                    <th className="num">Precio</th>
                    <th className="num">Descuento</th>
                    <th className="num">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        {item.productId ? <Link href={`/admin/productos/${item.productId}`}>{item.productName}</Link> : item.productName}
                        <div className="muted small">
                          {[item.color, item.size && `Talle ${item.size}`, item.sku && `SKU ${item.sku}`].filter(Boolean).join(" · ")}
                        </div>
                      </td>
                      <td className="num">{item.quantity}</td>
                      <td className="num">{money(item.unitPrice)}</td>
                      <td className="num">{toCents(item.discount) > 0 ? `−${money(item.discount)}` : "—"}</td>
                      <td className="num">{money(item.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <dl className="dl totals">
              <dt>Subtotal</dt>
              <dd className="num">{money(order.subtotal)}</dd>
              {applied.map((p) => (
                <Fragment key={p.id}>
                  <dt>{p.name}</dt>
                  <dd className="num">−{formatARS(toCents(p.amount))}</dd>
                </Fragment>
              ))}
              {toCents(order.paymentDiscount) > 0 && (
                <>
                  <dt>
                    Descuento {PAYMENT_LABELS[order.paymentMethod].toLowerCase()} ({Number(order.paymentDiscountPercent)}%)
                  </dt>
                  <dd className="num">−{money(order.paymentDiscount)}</dd>
                </>
              )}
              {ships && (
                <>
                  <dt>Envío</dt>
                  <dd className="num">{toCents(order.shippingCost) === 0 ? "Gratis" : money(order.shippingCost)}</dd>
                </>
              )}
              <dt>
                <strong>Total</strong>
              </dt>
              <dd className="num">
                <strong>{money(order.total)}</strong>
              </dd>
            </dl>
          </section>

          <section className="card">
            <h2>Pagos</h2>
            {order.payments.length === 0 ? (
              <p className="muted">Sin pagos registrados.</p>
            ) : (
              <ul className="plain-list">
                {order.payments.map((p) => (
                  <li key={p.id}>
                    <strong>{money(p.amount)}</strong> · {PAYMENT_LABELS[p.method]} · {formatDateTime(p.receivedAt)}
                    {p.reference && <> · Operación {p.reference}</>}
                    <div className="muted small">
                      Registrado por {who(p.adminUser)}
                      {p.note && <> · {p.note}</>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card">
            <h2>Historial</h2>
            <ol className="timeline">
              {order.statusHistory.map((h) => (
                <li key={h.id}>
                  <strong>{ORDER_STATUS_LABELS[h.toStatus]}</strong>
                  <time dateTime={h.createdAt.toISOString()}>
                    {formatDateTime(h.createdAt)} · {who(h.adminUser)}
                  </time>
                  {h.note && <div>{h.note}</div>}
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div className="stack">
          {next.length > 0 && (
            <section className="card">
              <h2>Acciones</h2>
              {order.status === "PENDING_PAYMENT" && isCashPickup && (
                <ActionForm action={collectCashAction.bind(null, order.id)} confirm={`¿Confirmás que se cobró ${money(order.total)} en efectivo y se entregó el pedido?`}>
                  <p className="field-hint">Se registra el cobro y el pedido queda entregado. Se descuenta el stock.</p>
                  <TextField label="Monto cobrado" name="amount" inputMode="decimal" placeholder={money(order.total)} hint="Dejalo vacío si es el total." />
                  <TextField label="Nota" name="note" />
                  <SubmitButton>Cobrar y entregar</SubmitButton>
                </ActionForm>
              )}
              {order.status === "PENDING_PAYMENT" && !isCashPickup && (
                <ActionForm action={confirmPaymentAction.bind(null, order.id)}>
                  <p className="field-hint">Al confirmar el pago se descuenta el stock.</p>
                  <TextField label="Número de operación" name="reference" />
                  <TextField label="Monto recibido" name="amount" inputMode="decimal" placeholder={money(order.total)} hint="Dejalo vacío si es el total." />
                  <TextField label="Nota" name="note" />
                  <SubmitButton>Confirmar pago</SubmitButton>
                </ActionForm>
              )}
              {order.status === "PREPARING" && ships && (
                <ActionForm action={manualDispatchAction.bind(null, order.id)}>
                  <p className="field-hint">Cargá el número de seguimiento de Correo Argentino.</p>
                  <TextField label="Número de seguimiento" name="trackingNumber" autoComplete="off" required />
                  <TextField label="Nota" name="note" />
                  <SubmitButton>Marcar como despachado</SubmitButton>
                </ActionForm>
              )}
              {(["PREPARING", "DELIVERED"] as const)
                .filter((s) => next.includes(s))
                .map((s) => (
                  <ActionForm key={s} action={changeStatusAction.bind(null, order.id)} className="inline-action">
                    <input type="hidden" name="to" value={s} />
                    <SubmitButton className={STATUS_BUTTONS[s].className}>{STATUS_BUTTONS[s].label}</SubmitButton>
                  </ActionForm>
                ))}
              {next.includes("CANCELLED") && (
                <details className="danger-zone">
                  <summary>Cancelar pedido</summary>
                  <ActionForm action={changeStatusAction.bind(null, order.id)} confirm={`¿Cancelar ${number}? Esta acción no se puede deshacer.`}>
                    <input type="hidden" name="to" value="CANCELLED" />
                    {order.status !== "PENDING_PAYMENT" && <p className="field-hint">El stock de los productos se repone.</p>}
                    <TextField label="Motivo" name="note" />
                    <SubmitButton className="btn btn-danger">Cancelar pedido</SubmitButton>
                  </ActionForm>
                </details>
              )}
            </section>
          )}

          <section className="card">
            <h2>Comprador</h2>
            <dl className="dl">
              <dt>Nombre</dt>
              <dd>{order.customerName}</dd>
              <dt>Email</dt>
              <dd>
                <a href={`mailto:${order.customerEmail}`}>{order.customerEmail}</a>
              </dd>
              <dt>Teléfono</dt>
              <dd>
                <a href={`tel:${order.customerPhone}`}>{order.customerPhone}</a>
              </dd>
              {order.customerDni && (
                <>
                  <dt>DNI</dt>
                  <dd>{order.customerDni}</dd>
                </>
              )}
              <dt>Pago</dt>
              <dd>{PAYMENT_LABELS[order.paymentMethod]}</dd>
            </dl>
            {order.customerNotes && (
              <blockquote className="note">
                <strong>Nota del comprador:</strong> {order.customerNotes}
              </blockquote>
            )}
          </section>

          <section className="card">
            <h2>Entrega</h2>
            <p>
              <strong>{DELIVERY_LABELS[order.deliveryMethod]}</strong>
            </p>
            {order.deliveryMethod === "HOME" && (
              <address>
                {order.street} {order.streetNumber}
                {order.floor && `, piso ${order.floor}`}
                {order.apartment && `, depto. ${order.apartment}`}
                <br />
                {order.city}, {order.provinceCode ? PROVINCES[order.provinceCode as keyof typeof PROVINCES] : ""} ({order.postalCode})
              </address>
            )}
            {order.deliveryMethod === "BRANCH" && (
              <address>
                {order.agencyName} <span className="muted small">({order.agencyId})</span>
                <br />
                {order.agencyAddress}
              </address>
            )}
            {order.shipment && (
              <dl className="dl">
                <dt>Seguimiento</dt>
                <dd>
                  <code>{order.shipment.trackingNumber ?? "—"}</code>
                  {order.shipment.status === "CANCELLED" && " (cancelado)"}
                </dd>
                <dt>Alta</dt>
                <dd>{order.shipment.createdViaApi ? "Por la API de Correo" : "Cargado a mano"}</dd>
                {order.shipment.lastTrackingStatus && (
                  <>
                    <dt>Último estado</dt>
                    <dd>{order.shipment.lastTrackingStatus}</dd>
                  </>
                )}
              </dl>
            )}
          </section>

          <section className="card">
            <h2>Link de seguimiento</h2>
            <p className="field-hint">Para compartir con el comprador. No muestra datos personales.</p>
            <input className="input" readOnly value={trackingUrl} aria-label="Link de seguimiento" />
            <div className="actions">
              <CopyButton text={trackingUrl} label="Copiar link" />
              <a className="btn btn-whatsapp btn-sm" href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer">
                Compartir por WhatsApp
              </a>
            </div>
          </section>

          <section className="card">
            <h2>Notas internas</h2>
            <ActionForm action={updateAdminNotesAction.bind(null, order.id)}>
              <TextAreaField label="Notas (no las ve el comprador)" name="adminNotes" defaultValue={order.adminNotes ?? ""} rows={4} />
              <SubmitButton className="btn btn-secondary">Guardar notas</SubmitButton>
            </ActionForm>
          </section>
        </div>
      </div>
    </>
  );
}
