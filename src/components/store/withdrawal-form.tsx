"use client";

import { withdrawalAction } from "@/app/(store)/actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { TextAreaField, TextField } from "@/components/ui/field";

export function WithdrawalForm({ orderNumber }: { orderNumber?: string }) {
  return (
    <ActionForm action={withdrawalAction} className="card withdrawal-form">
      <TextField label="Nombre y apellido" name="name" autoComplete="name" required maxLength={120} />
      <TextField label="Email" name="email" type="email" autoComplete="email" required maxLength={200} hint="El que usaste al comprar, así encontramos el pedido." />
      <TextField label="Teléfono (opcional)" name="phone" type="tel" autoComplete="tel" maxLength={20} />
      <TextField label="Número de pedido (opcional)" name="orderNumber" defaultValue={orderNumber} placeholder="RDX-000123" maxLength={20} autoComplete="off" />
      <TextAreaField label="Comentario (opcional)" name="comment" rows={3} maxLength={1000} hint="No hace falta que expliques el motivo." />
      <SubmitButton pendingLabel="Enviando…">Enviar solicitud de arrepentimiento</SubmitButton>
    </ActionForm>
  );
}
