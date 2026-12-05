import { formatARS } from "@/lib/money";
import { PAYMENT_LABELS } from "@/lib/orders/labels";
import type { PublicOrder } from "@/lib/store/public-order";

/** Ítems y totales congelados del pedido. */
export function OrderSummary({ order }: { order: PublicOrder }) {
  return (
    <>
      <ul className="order-items">
        {order.items.map((i) => (
          <li key={i.id}>
            <span>
              {i.name}
              {i.option && <span className="muted"> · {i.option}</span>}
              <span className="muted"> · x{i.quantity}</span>
            </span>
            <span>{formatARS(i.total)}</span>
          </li>
        ))}
      </ul>
      <dl className="summary">
        <div>
          <dt>Subtotal</dt>
          <dd>{formatARS(order.subtotal)}</dd>
        </div>
        {order.promotions.map((p) => (
          <div key={p.name} className="summary-discount">
            <dt>{p.name}</dt>
            <dd>{p.amount > 0 ? `−${formatARS(p.amount)}` : "Aplicada"}</dd>
          </div>
        ))}
        {order.paymentDiscount > 0 && (
          <div className="summary-discount">
            <dt>
              Descuento por {PAYMENT_LABELS[order.paymentMethod].toLowerCase()} ({order.paymentDiscountPercent}%)
            </dt>
            <dd>−{formatARS(order.paymentDiscount)}</dd>
          </div>
        )}
        <div>
          <dt>Envío</dt>
          <dd>{order.shippingCost > 0 ? formatARS(order.shippingCost) : "Gratis"}</dd>
        </div>
        <div className="summary-total">
          <dt>Total</dt>
          <dd>{formatARS(order.total)}</dd>
        </div>
      </dl>
    </>
  );
}
