import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isId } from "@/lib/admin/parse";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";
import { ConfirmButton } from "../../_components/confirm-button";
import { PageHeader } from "../../_components/ui";
import { deletePageAction } from "../actions";
import { PageForm } from "../page-form";

export const metadata: Metadata = { title: "Página" };

export default async function EditPagePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!isId(id)) notFound();
  const page = await db().page.findUnique({ where: { id } });
  if (!page) notFound();
  return (
    <>
      <PageHeader
        title={page.title}
        crumbs={[{ href: "/admin/paginas", label: "Páginas" }]}
        actions={
          <>
            <a className="btn btn-secondary btn-sm" href={`/paginas/${page.slug}`} target="_blank" rel="noopener">
              Ver en la tienda
            </a>
            <ConfirmButton action={deletePageAction.bind(null, page.id)} confirm={`¿Eliminar "${page.title}"? Los links que apunten a ella van a dar error.`}>
              Eliminar
            </ConfirmButton>
          </>
        }
      />
      <section className="card">
        <PageForm page={page} />
      </section>
    </>
  );
}
