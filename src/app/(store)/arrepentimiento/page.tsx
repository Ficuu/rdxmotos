import type { Metadata } from "next";
import { PrivacyNote } from "@/components/store/privacy-note";
import { WithdrawalForm } from "@/components/store/withdrawal-form";
import { isPrivacyPolicyPublished } from "@/lib/store/pages";

export const metadata: Metadata = {
  title: "Botón de arrepentimiento",
  description: "Arrepentite de una compra dentro de los 10 días corridos, sin dar explicaciones y sin necesidad de cuenta.",
  alternates: { canonical: "/arrepentimiento" },
};

type Props = { searchParams: Promise<{ pedido?: string | string[] }> };

export default async function WithdrawalPage({ searchParams }: Props) {
  const { pedido } = await searchParams;
  const orderNumber = typeof pedido === "string" && /^[A-Za-z0-9-]{1,20}$/.test(pedido) ? pedido : undefined;
  const policyPublished = await isPrivacyPolicyPublished();
  return (
    <div className="container narrow-page">
      <h1>Botón de arrepentimiento</h1>
      <p>
        Podés arrepentirte de una compra hecha en esta tienda dentro de los <strong>10 días corridos</strong> desde que recibiste el producto
        (o desde la compra, si la recibiste antes), sin dar explicaciones y sin costo: los gastos de devolución corren por nuestra cuenta (art. 34 de
        la Ley 24.240 y art. 1110 del Código Civil y Comercial).
      </p>
      <p>
        Completá el formulario. No hace falta tener cuenta. Al enviarlo te mostramos un <strong>código de arrepentimiento</strong> y después te
        contactamos para coordinar la devolución y el reintegro.
      </p>
      <WithdrawalForm orderNumber={orderNumber} />
      <PrivacyNote policyPublished={policyPublished}>Usamos estos datos solo para gestionar tu solicitud.</PrivacyNote>
    </div>
  );
}
