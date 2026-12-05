"use client";

import { findOrderAction } from "@/app/(store)/actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { TextField } from "@/components/ui/field";

export function TrackingForm() {
  return (
    <ActionForm action={findOrderAction} className="card tracking-form">
      <TextField label="Número de pedido" name="number" placeholder="RDX-000123" required maxLength={20} autoComplete="off" />
      <TextField label="Email con el que compraste" name="email" type="email" autoComplete="email" required maxLength={200} />
      <SubmitButton pendingLabel="Buscando…">Ver estado</SubmitButton>
    </ActionForm>
  );
}
