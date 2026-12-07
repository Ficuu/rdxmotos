import type { Metadata } from "next";
import { TrackingForm } from "@/components/store/tracking-form";

export const metadata: Metadata = {
  title: "Seguí tu pedido",
  description: "Consultá el estado de tu pedido con el número de pedido y el email que usaste al comprar.",
  alternates: { canonical: "/seguimiento" },
};

export default function TrackingPage() {
  return (
    <div className="container narrow-page">
      <h1>Seguí tu pedido</h1>
      <p>Ingresá el número de pedido y el email que usaste al comprar. También podés abrir el link que te mostramos al confirmar el pedido.</p>
      <TrackingForm />
    </div>
  );
}
