import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/admin";
import { PageHeader } from "../../_components/ui";
import { createProductAction } from "../actions";
import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "Nuevo producto" };

export default async function NewProductPage() {
  await requireAdmin();
  return (
    <>
      <PageHeader title="Nuevo producto" crumbs={[{ href: "/admin/productos", label: "Productos" }]} />
      <p className="muted">Después de crearlo vas a poder cargar imágenes, colores, talles y stock.</p>
      <ProductForm action={createProductAction} submitLabel="Crear producto" />
    </>
  );
}
