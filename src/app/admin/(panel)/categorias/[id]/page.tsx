import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isId } from "@/lib/admin/parse";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";
import { ConfirmButton } from "../../_components/confirm-button";
import { PageHeader } from "../../_components/ui";
import { deleteCategoryAction } from "../actions";
import { CategoryForm } from "../category-form";

export const metadata: Metadata = { title: "Categoría" };

export default async function EditCategoryPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!isId(id)) notFound();
  const category = await db().category.findUnique({ where: { id }, include: { _count: { select: { products: true } } } });
  if (!category) notFound();
  return (
    <>
      <PageHeader
        title={category.name}
        crumbs={[{ href: "/admin/categorias", label: "Categorías" }]}
        actions={
          <ConfirmButton
            action={deleteCategoryAction.bind(null, category.id)}
            confirm={`¿Eliminar "${category.name}"? ${category._count.products} productos dejan de estar en esta categoría (no se borran).`}
          >
            Eliminar
          </ConfirmButton>
        }
      />
      <section className="card narrow">
        <CategoryForm category={category} />
      </section>
    </>
  );
}
