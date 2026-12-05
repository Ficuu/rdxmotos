import type { Metadata } from "next";
import { CartView } from "@/components/store/cart-view";
import { getPublicSettings } from "@/lib/store/catalog";

export const metadata: Metadata = { title: "Carrito", robots: { index: false, follow: false } };

export default async function CartPage() {
  const settings = await getPublicSettings();
  return (
    <div className="container cart-page">
      <h1>Carrito de compras</h1>
      <CartView transferDiscountPercent={settings.transferDiscountPercent} cashDiscountPercent={settings.cashDiscountPercent} />
    </div>
  );
}
