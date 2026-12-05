"use client";

import Image from "next/image";
import Link from "next/link";
import { MAX_QUANTITY, removeFromCart, setQuantity, useCart } from "@/lib/cart/storage";
import { formatARS } from "@/lib/money";
import { CartSummary } from "./cart-summary";
import { useHydrated, useQuote } from "./use-quote";

export function CartView({ transferDiscountPercent, cashDiscountPercent }: { transferDiscountPercent: number | null; cashDiscountPercent: number | null }) {
  const hydrated = useHydrated();
  const items = useCart();
  const { quote, error, loading, notices, dismissNotices } = useQuote(items, null, null);

  if (!hydrated || (items.length > 0 && !quote && !error)) {
    return (
      <p className="muted" role="status">
        Cargando el carrito…
      </p>
    );
  }

  if (items.length === 0) {
    return (
      <div className="empty-state">
        {notices.length > 0 && <Notices notices={notices} onDismiss={dismissNotices} />}
        <p>Tu carrito está vacío.</p>
        <Link href="/productos" className="btn btn-primary">
          Ver productos
        </Link>
      </div>
    );
  }

  return (
    <div className="cart-layout" aria-busy={loading}>
      <div>
        {notices.length > 0 && <Notices notices={notices} onDismiss={dismissNotices} />}
        {error && (
          <p className="alert alert-error" role="alert">
            {error}
          </p>
        )}
        {quote && (
          <ul className="cart-lines">
            {quote.lines.map((l) => {
              const maxQty = Math.min(l.stock, MAX_QUANTITY);
              const option = [l.color, l.size].filter(Boolean).join(" / ");
              return (
                <li key={l.variantId} className="cart-line">
                  <Link href={`/producto/${l.slug}`} className="cart-line-img" tabIndex={-1} aria-hidden="true">
                    {l.image ? <Image src={l.image} alt="" width={96} height={96} sizes="96px" /> : <span className="product-card-noimg">Sin foto</span>}
                  </Link>
                  <div className="cart-line-info">
                    <Link href={`/producto/${l.slug}`} className="cart-line-name">
                      {l.productName}
                    </Link>
                    {option && <p className="muted">{option}</p>}
                    <p className="muted">{formatARS(l.unitPrice)} c/u</p>
                    {l.freeUnits > 0 && (
                      <p className="cart-line-promo">
                        Promo: {l.freeUnits} {l.freeUnits === 1 ? "unidad gratis" : "unidades gratis"}
                      </p>
                    )}
                    <button type="button" className="btn-link cart-line-remove" onClick={() => removeFromCart(l.variantId)}>
                      Quitar<span className="visually-hidden"> {l.productName}</span>
                    </button>
                  </div>
                  <div className="qty" role="group" aria-label={`Cantidad de ${l.productName}`}>
                    <button type="button" onClick={() => setQuantity(l.variantId, l.quantity - 1)} disabled={l.quantity <= 1} aria-label="Restar uno">
                      −
                    </button>
                    <output aria-live="polite">{l.quantity}</output>
                    <button type="button" onClick={() => setQuantity(l.variantId, l.quantity + 1)} disabled={l.quantity >= maxQty} aria-label="Sumar uno">
                      +
                    </button>
                  </div>
                  <div className="cart-line-total">
                    {l.discount > 0 && <span className="price-compare">{formatARS(l.unitPrice * l.quantity)}</span>}
                    <strong>{formatARS(l.total)}</strong>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p>
          <Link href="/productos">← Seguir comprando</Link>
        </p>
      </div>

      {quote && (
        <aside className="card cart-aside" aria-label="Resumen del pedido">
          <h2>Resumen</h2>
          <CartSummary quote={quote} shipping={false} />
          {quote.missingForFreeShipping !== null && (
            <p className="alert alert-info">Te faltan {formatARS(quote.missingForFreeShipping)} para tener envío gratis.</p>
          )}
          {(transferDiscountPercent || cashDiscountPercent) && (
            <ul className="cart-pay-hints">
              {transferDiscountPercent && <li>{transferDiscountPercent}% OFF pagando con transferencia.</li>}
              {cashDiscountPercent && <li>{cashDiscountPercent}% OFF pagando en efectivo al retirar en el local.</li>}
            </ul>
          )}
          <Link href="/checkout" className="btn btn-primary btn-block" aria-disabled={loading || undefined}>
            Iniciar compra
          </Link>
        </aside>
      )}
    </div>
  );
}

function Notices({ notices, onDismiss }: { notices: string[]; onDismiss: () => void }) {
  return (
    <div className="alert alert-warning" role="status">
      <ul>
        {notices.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
      <button type="button" className="btn-link" onClick={onDismiss}>
        Entendido
      </button>
    </div>
  );
}
