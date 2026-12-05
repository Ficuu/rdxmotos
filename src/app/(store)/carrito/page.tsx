import type { Metadata } from "next";
import { CartView } from "@/components/store/cart-view";

export const metadata: Metadata = { title: "Carrito", robots: { index: false, follow: false } };

export default function CartPage() {
  return (
    <div className="container cart-page">
      <h1>Carrito de compras</h1>
      <CartView />
    </div>
  );
}
