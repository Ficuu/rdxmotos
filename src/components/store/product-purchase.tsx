"use client";

import Link from "next/link";
import { useState } from "react";
import { BadgeStack, type TagView } from "@/components/ui/tag-badge";
import { Price } from "@/components/ui/price";
import { addToCart, MAX_QUANTITY, useCart } from "@/lib/cart/storage";
import { formatARS, percentOf, type Cents } from "@/lib/money";
import {
  colorHasStock,
  distinctValues,
  findVariant,
  imagesForColor,
  initialColor,
  initialSize,
  sizeHasStock,
  type ImageOption,
  type VariantOption,
} from "@/lib/store/variants";
import { CheckIcon } from "./icons";
import { ProductGallery } from "./product-gallery";

interface Props {
  name: string;
  price: Cents;
  compareAt: Cents | null;
  images: ImageOption[];
  variants: VariantOption[];
  tags: TagView[];
  transferDiscountPercent: number | null;
  header: React.ReactNode;
  details: React.ReactNode;
}

export function ProductPurchase({ name, price, compareAt, images, variants, tags, transferDiscountPercent, header, details }: Props) {
  const colors = distinctValues(variants, "color");
  const sizes = distinctValues(variants, "size");
  const [color, setColor] = useState<string | null>(() => initialColor(variants));
  const [size, setSize] = useState<string | null>(() => initialSize(variants, initialColor(variants)));
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const variant = findVariant(variants, color, size);
  const anyStock = variants.some((v) => v.stock > 0);
  const unitPrice = variant?.price ?? price;
  const cart = useCart();
  const inCart = variant ? (cart.find((i) => i.variantId === variant.id)?.quantity ?? 0) : 0;
  const maxQty = variant ? Math.max(0, Math.min(variant.stock, MAX_QUANTITY) - inCart) : 0;

  function chooseColor(c: string) {
    setColor(c);
    setAdded(null);
    setError(null);
    if (size && !sizeHasStock(variants, c, size)) setSize(initialSize(variants, c));
    setQuantity(1);
  }

  function chooseSize(s: string) {
    setSize(s);
    setAdded(null);
    setError(null);
    setQuantity(1);
  }

  function add() {
    if (!variant) {
      setError(sizes.length && !size ? "Elegí un talle." : "Elegí una opción.");
      return;
    }
    if (variant.stock <= 0) {
      setError("Esa combinación no tiene stock.");
      return;
    }
    if (maxQty <= 0) {
      setError("Ya tenés en el carrito todo el stock disponible.");
      return;
    }
    const qty = Math.min(quantity, maxQty);
    addToCart(variant.id, qty);
    setAdded(`Agregaste ${qty} ${qty === 1 ? "unidad" : "unidades"} al carrito.`);
    setError(null);
    setQuantity(1);
  }

  const optionLabel = (v: VariantOption | null) => [v?.color, v?.size].filter(Boolean).join(" / ");

  return (
    <div className="product-layout">
      <ProductGallery images={imagesForColor(images, color)} name={name}>
        <BadgeStack tags={tags} />
      </ProductGallery>

      <div className="product-info">
        {header}
        <Price price={unitPrice} compareAt={compareAt} />
        {transferDiscountPercent && (
          <p className="product-transfer">
            <strong>{formatARS(unitPrice - percentOf(unitPrice, transferDiscountPercent))}</strong> pagando con transferencia ({transferDiscountPercent}% OFF)
          </p>
        )}
        {tags
          .filter((t) => t.type === "PROMO")
          .map((t) => (
            <p key={t.id} className="promo-text" style={{ color: t.bgColor }}>
              {t.label}
            </p>
          ))}

        {!anyStock ? (
          <p className="product-out" role="status">
            Sin stock
          </p>
        ) : (
          <div className="purchase">
            {colors.length > 0 && (
              <fieldset className="option-group">
                <legend>
                  Color: <strong>{color ?? "elegí uno"}</strong>
                </legend>
                <div className="pills">
                  {colors.map((c) => {
                    const available = colorHasStock(variants, c);
                    return (
                      <button
                        key={c}
                        type="button"
                        className="pill"
                        aria-pressed={c === color}
                        disabled={!available}
                        onClick={() => chooseColor(c)}
                        title={available ? undefined : "Sin stock"}
                      >
                        {c}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}
            {sizes.length > 0 && (
              <fieldset className="option-group">
                <legend>
                  Talle: <strong>{size ?? "elegí uno"}</strong>
                </legend>
                <div className="pills">
                  {sizes.map((s) => {
                    const available = sizeHasStock(variants, color, s);
                    return (
                      <button
                        key={s}
                        type="button"
                        className="pill"
                        aria-pressed={s === size}
                        disabled={!available}
                        onClick={() => chooseSize(s)}
                        title={available ? undefined : "Sin stock"}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}

            {variant && variant.stock > 0 && variant.stock <= 3 && <p className="product-low-stock">{variant.stock === 1 ? "¡Última unidad!" : `¡Últimas ${variant.stock} unidades!`}</p>}

            <div className="purchase-row">
              <div className="qty" role="group" aria-label="Cantidad">
                <button type="button" onClick={() => setQuantity((q) => Math.max(1, q - 1))} disabled={quantity <= 1} aria-label="Restar uno">
                  −
                </button>
                <output aria-live="polite">{quantity}</output>
                <button type="button" onClick={() => setQuantity((q) => Math.min(Math.max(1, maxQty), q + 1))} disabled={quantity >= maxQty} aria-label="Sumar uno">
                  +
                </button>
              </div>
              <button type="button" className="btn btn-primary purchase-add" onClick={add}>
                Agregar al carrito
              </button>
            </div>

            <div aria-live="polite">
              {error && <p className="field-error purchase-msg">{error}</p>}
              {added && (
                <div className="alert alert-success purchase-added">
                  <CheckIcon size={18} /> {added} {optionLabel(variant) && <span className="muted">({optionLabel(variant)})</span>}
                  <Link href="/carrito" className="btn btn-secondary btn-sm">
                    Ver carrito
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
        {details}
      </div>
    </div>
  );
}
