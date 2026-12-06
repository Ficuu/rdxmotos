import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyButton } from "@/components/ui/copy-button";
import { formatDateTime } from "@/lib/dates";
import { db } from "@/lib/db";
import { WITHDRAWAL_CODE_RE, WITHDRAWAL_STATUS_LABELS } from "@/lib/withdrawal/withdrawal";

export const metadata: Metadata = { title: "Solicitud de arrepentimiento", robots: { index: false, follow: false } };

type Props = { params: Promise<{ codigo: string }> };

/** Constancia de la solicitud. Muestra solo el código, la fecha y el estado: nada de datos personales. */
export default async function WithdrawalReceiptPage({ params }: Props) {
  const { codigo } = await params;
  if (!WITHDRAWAL_CODE_RE.test(codigo)) notFound();
  const request = await db().withdrawalRequest.findUnique({ where: { code: codigo }, select: { code: true, status: true, createdAt: true } });
  if (!request) notFound();
  return (
    <div className="container narrow-page">
      <h1>Recibimos tu solicitud de arrepentimiento</h1>
      <div className="card withdrawal-receipt" role="status">
        <p>Tu código de arrepentimiento es:</p>
        <p className="withdrawal-code">
          <strong>{request.code}</strong> <CopyButton text={request.code} label="Copiar código" />
        </p>
        <p className="muted">
          Enviada el {formatDateTime(request.createdAt)} · Estado: {WITHDRAWAL_STATUS_LABELS[request.status]}
        </p>
      </div>
      <p>Guardá el código: identifica tu solicitud. Te vamos a contactar por email o teléfono para coordinar la devolución del producto y el reintegro.</p>
      <p>
        <Link href="/">Volver a la tienda</Link>
      </p>
    </div>
  );
}
