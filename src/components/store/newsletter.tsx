"use client";

import { subscribeAction } from "@/app/(store)/actions";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { TextField } from "@/components/ui/field";

export function Newsletter() {
  return (
    <section className="newsletter" aria-labelledby="newsletter-title">
      <div className="container newsletter-inner">
        <div>
          <h2 id="newsletter-title">Suscribite a nuestro newsletter</h2>
          <p>Enterate primero de las novedades y promociones.</p>
        </div>
        <ActionForm action={subscribeAction} className="newsletter-form">
          <div className="newsletter-fields">
            <TextField label="Nombre (opcional)" name="name" id="newsletter-name" autoComplete="given-name" maxLength={80} />
            <TextField label="Email" name="email" id="newsletter-email" type="email" autoComplete="email" required maxLength={200} />
            <SubmitButton pendingLabel="Enviando…">Suscribirme</SubmitButton>
          </div>
        </ActionForm>
      </div>
    </section>
  );
}
