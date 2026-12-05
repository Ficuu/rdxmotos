"use client";

import Link from "next/link";
import { cartCount, useCart } from "@/lib/cart/storage";
import { CartIcon } from "./icons";

export function CartLink() {
  const count = cartCount(useCart());
  return (
    <Link href="/carrito" className="header-cart" aria-label={count ? `Carrito: ${count} ${count === 1 ? "producto" : "productos"}` : "Carrito vacío"}>
      <CartIcon />
      <span className="header-cart-count" aria-hidden="true" data-empty={count === 0 || undefined}>
        {count}
      </span>
    </Link>
  );
}
