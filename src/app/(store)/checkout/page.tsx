import type { Metadata } from "next";
import { CheckoutForm } from "@/components/store/checkout-form";
import { PROVINCES } from "@/lib/provinces";
import { getPublicSettings } from "@/lib/store/catalog";
import { isPrivacyPolicyPublished } from "@/lib/store/pages";

export const metadata: Metadata = { title: "Finalizar compra", robots: { index: false, follow: false } };

export default async function CheckoutPage() {
  const [settings, privacyPublished] = await Promise.all([getPublicSettings(), isPrivacyPolicyPublished()]);
  return (
    <div className="container checkout-page">
      <h1>Finalizar compra</h1>
      <CheckoutForm
        shippingCost={settings.shippingCost}
        pickup={settings.pickup}
        cashEnabled={settings.cashEnabled}
        transferDiscountPercent={settings.transferDiscountPercent}
        cashDiscountPercent={settings.cashDiscountPercent}
        provinces={Object.entries(PROVINCES).map(([value, label]) => ({ value, label }))}
        // El envío a sucursal necesita el listado de sucursales de Correo Argentino; se habilita cuando esté conectado.
        branchAvailable={false}
        privacyPublished={privacyPublished}
      />
    </div>
  );
}
