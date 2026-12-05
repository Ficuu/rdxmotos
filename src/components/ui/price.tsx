import { formatARS, type Cents } from "@/lib/money";

export function discountPercent(price: Cents, compareAt: Cents | null | undefined): number | null {
  if (!compareAt || compareAt <= price) return null;
  return Math.round(((compareAt - price) / compareAt) * 100);
}

/** Precio de lista; si hay precio anterior, lo muestra tachado con el % OFF. */
export function Price({ price, compareAt }: { price: Cents; compareAt?: Cents | null }) {
  const off = discountPercent(price, compareAt);
  return (
    <div className="price">
      <span className="price-current">{formatARS(price)}</span>
      {off !== null && compareAt && (
        <>
          <span className="price-compare">
            <span className="visually-hidden">Antes </span>
            {formatARS(compareAt)}
          </span>
          <span className="price-off">{off}% OFF</span>
        </>
      )}
    </div>
  );
}
