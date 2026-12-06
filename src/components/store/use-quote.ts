"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { quoteCartAction } from "@/app/(store)/actions";
import { readCart, writeCart, type CartItem } from "@/lib/cart/storage";
import type { QuoteResult } from "@/lib/cart/quote";

type Delivery = "HOME" | "BRANCH" | "PICKUP" | null;
type Payment = "TRANSFER" | "CASH" | null;

const noop = () => () => {};

/** true después de hidratar: antes, el carrito del navegador todavía no se leyó. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}

/**
 * Cotiza el carrito en el servidor cada vez que cambia (con una pequeña espera).
 * Si una variante ya no se vende o no alcanza el stock, corrige el carrito guardado y avisa.
 */
export function useQuote(items: CartItem[], delivery: Delivery, paymentMethod: Payment) {
  const [quote, setQuote] = useState<QuoteResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [notices, setNotices] = useState<string[]>([]);
  const [nonce, setNonce] = useState(0);
  // Para qué combinación de carrito, entrega y pago es la cotización (o el error) que se muestra.
  const [settled, setSettled] = useState<{ key: string; paymentMethod: Payment } | null>(null);
  const request = useRef(0);
  const key = JSON.stringify([items, delivery, paymentMethod, nonce]);

  useEffect(() => {
    const id = ++request.current;
    const timer = window.setTimeout(async () => {
      if (items.length === 0) {
        setQuote(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      const res = await quoteCartAction({ items, delivery, paymentMethod }).catch(() => ({ ok: false as const, message: "No pudimos actualizar el carrito. Revisá tu conexión." }));
      if (id !== request.current) return; // llegó una respuesta vieja
      setLoading(false);
      setSettled({ key, paymentMethod });
      if (!res.ok) {
        setError(res.message);
        return;
      }
      setError(null);
      setQuote(res.quote);
      const { removed, adjusted, lines } = res.quote;
      if (removed.length === 0 && adjusted.length === 0) return;
      const messages = [
        ...removed.map((r) => `${r.name ?? "Un producto"} ya no está disponible y lo sacamos del carrito.`),
        ...adjusted.map((variantId) => {
          const line = lines.find((l) => l.variantId === variantId);
          return line ? `Solo quedan ${line.quantity} de ${line.productName}: ajustamos la cantidad.` : "Ajustamos una cantidad al stock disponible.";
        }),
      ];
      setNotices(messages);
      const removedIds = new Set(removed.map((r) => r.variantId));
      writeCart(
        readCart()
          .filter((i) => !removedIds.has(i.variantId))
          .map((i) => (adjusted.includes(i.variantId) ? { ...i, quantity: lines.find((l) => l.variantId === i.variantId)?.quantity ?? i.quantity } : i)),
      );
    }, 250);
    return () => window.clearTimeout(timer);
    // `key` resume items, entrega y pago.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Mientras corre la espera previa a cotizar, lo que se muestra corresponde a la selección anterior.
  const stale = items.length > 0 && settled?.key !== key;
  return {
    quote: items.length ? quote : null,
    quotedPaymentMethod: settled?.paymentMethod ?? paymentMethod,
    error,
    loading: loading || stale,
    notices, dismissNotices: () => setNotices([]), refresh: () => setNonce((n) => n + 1) };
}
