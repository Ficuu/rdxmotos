import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isId } from "@/lib/admin/parse";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";
import { ConfirmButton } from "../../_components/confirm-button";
import { PageHeader } from "../../_components/ui";
import { deleteBrandAction } from "../actions";
import { BrandForm } from "../brand-form";

export const metadata: Metadata = { title: "Marca" };

export default async function EditBrandPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!isId(id)) notFound();
  const brand = await db().brand.findUnique({ where: { id }, include: { _count: { select: { products: true } } } });
  if (!brand) notFound();
  return (
    <>
      <PageHeader
        title={brand.name}
        crumbs={[{ href: "/admin/marcas", label: "Marcas" }]}
        actions={
          <ConfirmButton
            action={deleteBrandAction.bind(null, brand.id)}
            confirm={`¿Eliminar "${brand.name}"? ${brand._count.products} productos quedan sin marca (no se borran).`}
          >
            Eliminar
          </ConfirmButton>
        }
      />
      <section className="card narrow">
        <BrandForm brand={brand} />
      </section>
    </>
  );
}
