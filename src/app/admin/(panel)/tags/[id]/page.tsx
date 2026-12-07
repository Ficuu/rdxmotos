import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isId } from "@/lib/admin/parse";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";
import { ConfirmButton } from "../../_components/confirm-button";
import { PageHeader } from "../../_components/ui";
import { deleteTagAction } from "../actions";
import { TagForm } from "../tag-form";

export const metadata: Metadata = { title: "Tag" };

export default async function EditTagPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!isId(id)) notFound();
  const tag = await db().tag.findUnique({ where: { id }, include: { _count: { select: { products: true } } } });
  if (!tag) notFound();
  return (
    <>
      <PageHeader
        title={`Tag “${tag.label}”`}
        crumbs={[{ href: "/admin/tags", label: "Tags" }]}
        actions={
          <ConfirmButton action={deleteTagAction.bind(null, tag.id)} confirm={`¿Eliminar el tag "${tag.label}"? Se quita de ${tag._count.products} productos.`}>
            Eliminar
          </ConfirmButton>
        }
      />
      <section className="card narrow">
        <TagForm tag={tag} />
      </section>
    </>
  );
}
