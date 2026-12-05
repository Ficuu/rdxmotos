import Link from "next/link";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { requireAdmin } from "@/lib/auth/admin";
import { logoutAction } from "../auth-actions";
import { AdminNav } from "./admin-nav";
import "../admin.css";

export const metadata: Metadata = {
  title: { default: "Panel", template: "%s · Panel RDX Motos" },
  robots: { index: false, follow: false },
};

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const admin = await requireAdmin();
  return (
    <div className="admin">
      <aside className="admin-sidebar">
        <Link href="/admin" className="admin-brand">
          <img src="/brand/logo.webp" alt="RDX Motos — inicio del panel" width={200} height={80} />
        </Link>
        <AdminNav />
        <div className="admin-user">
          <div>{admin.name ?? admin.username}</div>
          <Link href="/admin/cuenta" className="btn-link">
            Mi cuenta
          </Link>
          {" · "}
          <form action={logoutAction} className="inline-form">
            <button type="submit" className="btn btn-link">
              Salir
            </button>
          </form>
        </div>
      </aside>
      <main className="admin-main">{children}</main>
    </div>
  );
}
