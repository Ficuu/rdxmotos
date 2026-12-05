import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/admin";
import { PageHeader } from "../../_components/ui";
import { PageForm } from "../page-form";

export const metadata: Metadata = { title: "Nueva página" };

export default async function NewPagePage() {
  await requireAdmin();
  return (
    <>
      <PageHeader title="Nueva página" crumbs={[{ href: "/admin/paginas", label: "Páginas" }]} />
      <section className="card">
        <PageForm />
      </section>
    </>
  );
}
