import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { TextField } from "@/components/ui/field";
import { getAdmin } from "@/lib/auth/admin";
import { loginAction } from "../auth-actions";
import "../admin.css";

export const metadata: Metadata = { title: "Ingresar", robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await getAdmin()) redirect("/admin");
  const { next } = await searchParams;
  return (
    <main className="login-page">
      <div className="login-card card">
        <img src="/brand/logo.webp" alt="RDX Motos" width={200} height={80} className="login-logo" />
        <h1>Panel de administración</h1>
        <ActionForm action={loginAction}>
          <input type="hidden" name="next" value={next ?? ""} />
          <TextField label="Usuario" name="username" autoComplete="username" required autoFocus />
          <TextField label="Contraseña" name="password" type="password" autoComplete="current-password" required />
          <SubmitButton className="btn btn-primary btn-block">Ingresar</SubmitButton>
        </ActionForm>
      </div>
    </main>
  );
}
