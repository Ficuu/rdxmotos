import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckIcon } from "@/components/store/icons";
import { formatDateTime } from "@/lib/dates";
import { DELIVERY_LABELS } from "@/lib/orders/labels";
import { formatOrderNumber, type OrderStatus } from "@/lib/orders/state-machine";
import { getPublicOrder } from "@/lib/store/public-order";

export const metadata: Metadata = { title: "Estado del pedido", robots: { index: false, follow: false } };

type Params = Promise<{ token: string }>;

const SHIPPING_STEPS: { status: OrderStatus; label: string }[] = [
  { status: "PENDING_PAYMENT", label: "Pedido recibido" },
  { status: "PAID", label: "Pago confirmado" },
  { status: "PREPARING", label: "En preparación" },
  { status: "SHIPPED", label: "Despachado" },
  { status: "DELIVERED", label: "Entregado" },
];
const PICKUP_STEPS: { status: OrderStatus; label: string }[] = [
  { status: "PENDING_PAYMENT", label: "Pedido recibido" },
  { status: "PAID", label: "Pago confirmado" },
  { status: "PREPARING", label: "En preparación" },
  { status: "DELIVERED", label: "Retirado" },
];

/** Seguimiento público: solo estados, fechas y eventos del envío. Sin datos personales. */
export default async function TrackingDetailPage({ params }: { params: Params }) {
  const { token } = await params;
  const order = await getPublicOrder(token);
  if (!order) notFound();

  const steps = order.deliveryMethod === "PICKUP" ? PICKUP_STEPS : SHIPPING_STEPS;
  const lastAt = (status: OrderStatus) => order.history.filter((h) => h.status === status).at(-1)?.at ?? (status === "PENDING_PAYMENT" ? order.createdAt : null);
  const currentIndex = steps.findIndex((s) => s.status === order.status);
  const cancelledAt = order.status === "CANCELLED" ? lastAt("CANCELLED") : null;

  return (
    <div className="container narrow-page">
      <h1>Pedido {formatOrderNumber(order.number)}</h1>
      <p className="muted">{DELIVERY_LABELS[order.deliveryMethod]}</p>

      {order.status === "CANCELLED" ? (
        <div className="alert alert-error">Este pedido fue cancelado{cancelledAt ? ` el ${formatDateTime(cancelledAt)}` : ""}.</div>
      ) : (
        <ol className="steps">
          {steps.map((s, i) => {
            const done = i <= currentIndex;
            const at = done ? lastAt(s.status) : null;
            return (
              <li key={s.status} className="step" data-done={done || undefined} aria-current={i === currentIndex ? "step" : undefined}>
                <span className="step-dot" aria-hidden="true">
                  {done && <CheckIcon size={14} />}
                </span>
                <span className="step-label">{s.label}</span>
                {at && <span className="step-date">{formatDateTime(at)}</span>}
                <span className="visually-hidden">{done ? "(completado)" : "(pendiente)"}</span>
              </li>
            );
          })}
        </ol>
      )}

      {order.deliveryMethod !== "PICKUP" && order.status !== "CANCELLED" && (
        <section className="card tracking-shipment">
          <h2>Envío</h2>
          {order.shipment?.trackingNumber ? (
            <p>
              Número de seguimiento de Correo Argentino: <strong className="tracking-number">{order.shipment.trackingNumber}</strong>
            </p>
          ) : (
            <p className="muted">Todavía no despachamos el pedido. Cuando lo hagamos, vas a ver acá el número de seguimiento.</p>
          )}
          {order.shipment && order.shipment.events.length > 0 ? (
            <ol className="tracking-events">
              {order.shipment.events.map((e) => (
                <li key={e.id}>
                  <span className="tracking-event-date">{formatDateTime(e.occurredAt)}</span>
                  <span>
                    {e.description}
                    {e.location && <span className="muted"> · {e.location}</span>}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            order.shipment?.trackingNumber && <p className="muted">Sin seguimiento disponible por el momento.</p>
          )}
        </section>
      )}

      <p>
        <Link href={`/pedido/${token}`}>Ver el detalle y los datos de pago</Link>
      </p>
    </div>
  );
}
