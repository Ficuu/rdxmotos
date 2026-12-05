"use client";

import { useSyncExternalStore } from "react";

/** El carrito guarda solo variante y cantidad: precios y stock siempre se piden al servidor. */
export interface CartItem {
  variantId: string;
  quantity: number;
}

const KEY = "rdx-cart-v1";
const EVENT = "rdx-cart-change";
export const MAX_QUANTITY = 20;
export const MAX_LINES = 50;

function sanitize(value: unknown): CartItem[] {
  if (!Array.isArray(value)) return [];
  const merged = new Map<string, number>();
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const { variantId, quantity } = raw as Record<string, unknown>;
    if (typeof variantId !== "string" || !/^[a-z0-9]{1,40}$/i.test(variantId)) continue;
    if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1) continue;
    merged.set(variantId, Math.min((merged.get(variantId) ?? 0) + quantity, MAX_QUANTITY));
  }
  return [...merged].slice(0, MAX_LINES).map(([variantId, quantity]) => ({ variantId, quantity }));
}

let cache: { raw: string | null; items: CartItem[] } = { raw: null, items: [] };
const EMPTY: CartItem[] = [];

export function readCart(): CartItem[] {
  if (typeof window === "undefined") return EMPTY;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return EMPTY;
  }
  if (raw !== cache.raw) {
    let parsed: unknown = [];
    try {
      parsed = raw ? JSON.parse(raw) : [];
    } catch {
      parsed = [];
    }
    cache = { raw, items: sanitize(parsed) };
  }
  return cache.items;
}

export function writeCart(items: CartItem[]): void {
  const clean = sanitize(items);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(clean));
  } catch {
    // Sin localStorage (modo privado estricto): el carrito no persiste.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function addToCart(variantId: string, quantity = 1): void {
  const items = readCart().map((i) => ({ ...i }));
  const existing = items.find((i) => i.variantId === variantId);
  if (existing) existing.quantity = Math.min(existing.quantity + quantity, MAX_QUANTITY);
  else items.push({ variantId, quantity: Math.min(quantity, MAX_QUANTITY) });
  writeCart(items);
}

export function setQuantity(variantId: string, quantity: number): void {
  writeCart(
    readCart()
      .map((i) => (i.variantId === variantId ? { ...i, quantity } : i))
      .filter((i) => i.quantity > 0),
  );
}

export function removeFromCart(variantId: string): void {
  writeCart(readCart().filter((i) => i.variantId !== variantId));
}

export function clearCart(): void {
  writeCart([]);
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange); // cambios en otra pestaña
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Carrito reactivo. En el servidor (y en la primera hidratación) es vacío. */
export function useCart(): CartItem[] {
  return useSyncExternalStore(subscribe, readCart, () => EMPTY);
}

export function cartCount(items: CartItem[]): number {
  return items.reduce((n, i) => n + i.quantity, 0);
}
