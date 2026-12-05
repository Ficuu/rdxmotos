import { formatARS } from "@/lib/money";
import type { QuoteResult } from "@/lib/cart/quote";

/** Resumen de importes. Con `shipping` en false, el envío se informa como "a calcular". */
export function CartSummary({ quote, shipping, paymentLabel }: { quote: QuoteResult; shipping: boolean; paymentLabel?: string }) {
  return (
    <dl className="summary">
      <div>
        <dt>Subtotal</dt>
        <dd>{formatARS(quote.subtotal)}</dd>
      </div>
      {quote.appliedPromotions.map((p) => (
        <div key={p.id} className="summary-discount">
          <dt>{p.name}</dt>
          <dd>{p.amount > 0 ? `−${formatARS(p.amount)}` : "Aplicada"}</dd>
        </div>
      ))}
      {quote.paymentDiscount > 0 && (
        <div className="summary-discount">
          <dt>
            Descuento {paymentLabel ? `por ${paymentLabel.toLowerCase()}` : "por medio de pago"} ({quote.paymentDiscountPercent}%)
          </dt>
          <dd>−{formatARS(quote.paymentDiscount)}</dd>
        </div>
      )}
      <div>
        <dt>Envío</dt>
        <dd>{!shipping ? "Se calcula en el checkout" : quote.freeShipping || quote.shippingCost === 0 ? "Gratis" : formatARS(quote.shippingCost)}</dd>
      </div>
      <div className="summary-total">
        <dt>Total</dt>
        <dd>{formatARS(quote.total)}</dd>
      </div>
    </dl>
  );
}
