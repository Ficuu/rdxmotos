import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isId } from "@/lib/admin/parse";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";
import { ConfirmButton } from "../../_components/confirm-button";
import { PageHeader } from "../../_components/ui";
import { deletePromotionAction } from "../actions";
import { PromotionForm } from "../promotion-form";

export const metadata: Metadata = { title: "Promoción" };

export default async function EditPromotionPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!isId(id)) notFound();
  const promotion = await db().promotion.findUnique({ where: { id }, include: { tags: { select: { id: true, label: true } } } });
  if (!promotion) notFound();
  return (
    <>
      <PageHeader
        title={promotion.name}
        crumbs={[{ href: "/admin/promociones", label: "Promociones" }]}
        actions={
          <ConfirmButton
            action={deletePromotionAction.bind(null, promotion.id)}
            confirm={`¿Eliminar "${promotion.name}"? Los pedidos ya hechos no cambian. Si solo querés frenarla, desmarcá "Activa".`}
          >
            Eliminar
          </ConfirmButton>
        }
      />
      <div className="admin-grid">
        <section className="card">
          <PromotionForm promotion={promotion} />
        </section>
        <section className="card">
          <h2>Tags asociados</h2>
          {promotion.tags.length === 0 ? (
            <p className="muted">
              Ningún tag. Si el alcance es “productos con tag”, la promoción no se aplica hasta que asocies uno en <Link href="/admin/tags">Tags</Link>.
            </p>
          ) : (
            <ul className="plain-list">
              {promotion.tags.map((t) => (
                <li key={t.id}>
                  <Link href={`/admin/tags/${t.id}`}>{t.label}</Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
