import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { TextField } from "@/components/ui/field";
import { requireAdmin } from "@/lib/auth/admin";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password";
import { changePasswordAction } from "../../auth-actions";
import { PageHeader } from "../_components/ui";

export const metadata: Metadata = { title: "Mi cuenta" };

export default async function AccountPage() {
  const admin = await requireAdmin();
  return (
    <>
      <PageHeader title="Mi cuenta" />
      <section className="card narrow">
        <p>
          Usuario: <strong>{admin.username}</strong>
        </p>
        <h2>Cambiar contraseña</h2>
        <ActionForm action={changePasswordAction}>
          <input type="text" name="username" value={admin.username} autoComplete="username" readOnly hidden />
          <TextField label="Contraseña actual" name="current" type="password" autoComplete="current-password" required />
          <TextField
            label="Nueva contraseña"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={MIN_PASSWORD_LENGTH}
            hint={`Al menos ${MIN_PASSWORD_LENGTH} caracteres.`}
            required
          />
          <TextField label="Repetí la nueva contraseña" name="confirm" type="password" autoComplete="new-password" required />
          <SubmitButton>Cambiar contraseña</SubmitButton>
        </ActionForm>
      </section>
    </>
  );
}
