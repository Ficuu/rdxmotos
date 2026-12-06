import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OrderSummary } from "@/components/store/order-summary";
import { WhatsAppIcon } from "@/components/store/icons";
import { CopyButton } from "@/components/ui/copy-button";
import { formatDateTime } from "@/lib/dates";
import { formatARS, fromCents } from "@/lib/money";
import { DELIVERY_LABELS, PAYMENT_LABELS } from "@/lib/orders/labels";
import { formatOrderNumber, ORDER_STATUS_LABELS } from "@/lib/orders/state-machine";
import { getPublicSettings } from "@/lib/store/catalog";
import { getPublicOrder } from "@/lib/store/public-order";
import { whatsappLink } from "@/lib/store/settings";

export const metadata: Metadata = { title: "Tu pedido", robots: { index: false, follow: false } };

type Params = Promise<{ token: string }>;

export default async function OrderPage({ params }: { params: Params }) {
  const { token } = await params;
  const [order, settings] = await Promise.all([getPublicOrder(token), getPublicSettings()]);
  if (!order) notFound();

  const number = formatOrderNumber(order.number);
  const pendingTransfer = order.status === "PENDING_PAYMENT" && order.paymentMethod === "TRANSFER";
  const wa = whatsappLink(settings.whatsapp, `¡Hola! Te envío el comprobante de pago del pedido ${number}.`);
  const bank = settings.bank;
  const bankRows = [
    { label: "Alias", value: bank.alias },
    { label: "CBU/CVU", value: bank.cbu },
    { label: "Titular", value: bank.holder },
    { label: "CUIT/CUIL", value: bank.taxId },
    { label: "Banco", value: bank.name },
  ].filter((r): r is { label: string; value: string } => Boolean(r.value));

  return (
    <div className="container order-page">
      <header className="order-header">
        {order.status === "CANCELLED" ? <h1>Pedido cancelado</h1> : <h1>¡Gracias por tu compra!</h1>}
        <p className="order-number">
          Pedido <strong>{number}</strong> · {ORDER_STATUS_LABELS[order.status]}
        </p>
        <p className="muted">Guardá este link para volver a ver tu pedido.</p>
      </header>

      <div className="order-layout">
        <div className="order-main">
          {order.status === "CANCELLED" && (
            <div className="alert alert-error">
              Este pedido fue cancelado. Si creés que es un error, escribinos{wa ? " por WhatsApp" : ""}.
            </div>
          )}

          {pendingTransfer && (
            <section className="card order-pay">
              <h2>Pagá con transferencia</h2>
              <p>
                Transferí <strong className="order-amount">{formatARS(order.total)}</strong>{" "}
                <CopyButton text={fromCents(order.total)} label="Copiar monto" />
              </p>
              {bankRows.length > 0 ? (
                <dl className="bank-data">
                  {bankRows.map((r) => (
                    <div key={r.label}>
                      <dt>{r.label}</dt>
                      <dd>
                        <span className="bank-value">{r.value}</span>
                        {(r.label === "Alias" || r.label === "CBU/CVU") && <CopyButton text={r.value} label={`Copiar ${r.label.split("/")[0]!.toLowerCase()}`} />}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="alert alert-info">Escribinos y te pasamos los datos de la cuenta.</p>
              )}
              {order.expiresAt && (
                <p className="alert alert-warning">
                  Tenés tiempo hasta el <strong>{formatDateTime(order.expiresAt)}</strong>. Si no recibimos el pago, el pedido se cancela automáticamente.
                </p>
              )}
              <p>Cuando hagas la transferencia, envianos el comprobante indicando el número de pedido.</p>
              {wa && (
                <a href={wa} className="btn btn-whatsapp" target="_blank" rel="noopener noreferrer">
                  <WhatsAppIcon size={20} /> Enviar comprobante por WhatsApp
                </a>
              )}
            </section>
          )}

          {order.status === "PENDING_PAYMENT" && order.paymentMethod === "CASH" && (
            <section className="card">
              <h2>Pagás en efectivo al retirar</h2>
              <p>
                Total a pagar: <strong className="order-amount">{formatARS(order.total)}</strong>
              </p>
              {order.expiresAt && <p className="muted">Reservamos el pedido hasta el {formatDateTime(order.expiresAt)}.</p>}
            </section>
          )}

          <section className="card">
            <h2>Entrega</h2>
            <p>
              <strong>{DELIVERY_LABELS[order.deliveryMethod]}</strong> · Pago: {PAYMENT_LABELS[order.paymentMethod]}
            </p>
            {order.deliveryMethod === "PICKUP" && settings.pickup && (
              <>
                <p>
                  <strong>Dirección:</strong> {settings.pickup.address}
                </p>
                {settings.pickup.hours && (
                  <p>
                    <strong>Horarios:</strong> {settings.pickup.hours}
                  </p>
                )}
                {settings.pickup.instructions && <p>{settings.pickup.instructions}</p>}
                <p className="muted">Te contactamos cuando esté listo para retirar.</p>
              </>
            )}
            {order.deliveryMethod === "HOME" && <p className="muted">Lo enviamos por Correo Argentino a la dirección que nos indicaste. Cuando lo despachemos, vas a ver el número de seguimiento.</p>}
            {order.deliveryMethod === "BRANCH" && order.agencyName && <p>Sucursal: {order.agencyName}</p>}
            <Link href={`/seguimiento/${token}`} className="btn btn-outline btn-sm">
              Ver el estado del pedido
            </Link>
          </section>
        </div>

        <aside className="card order-aside" aria-label="Detalle del pedido">
          <h2>Detalle</h2>
          <OrderSummary order={order} />
          <p className="field-hint">Realizado el {formatDateTime(order.createdAt)}</p>
          {order.status !== "CANCELLED" && (
            <p className="field-hint">
              ¿Te arrepentiste? <Link href={`/arrepentimiento?pedido=${formatOrderNumber(order.number)}`}>Botón de arrepentimiento</Link>
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
