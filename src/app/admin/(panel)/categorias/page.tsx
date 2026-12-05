import Link from "next/link";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";
import { Empty, PageHeader, YesNo } from "../_components/ui";
import { CategoryForm } from "./category-form";

export const metadata: Metadata = { title: "Categorías" };

export default async function CategoriesPage() {
  await requireAdmin();
  const categories = await db().category.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { products: true } } },
  });
  const roots = categories.filter((c) => !c.parentId);
  const childrenOf = (id: string) => categories.filter((c) => c.parentId === id);
  const rows = roots.flatMap((r) => [{ ...r, depth: 0 }, ...childrenOf(r.id).map((c) => ({ ...c, depth: 1 }))]);

  return (
    <>
      <PageHeader title="Categorías" />
      <div className="admin-grid">
        <section className="card">
          {rows.length === 0 ? (
            <Empty>Todavía no hay categorías.</Empty>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Slug</th>
                  <th className="num">Productos</th>
                  <th>Visible</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td style={{ paddingLeft: c.depth ? "2rem" : undefined }}>
                      {c.depth ? "↳ " : ""}
                      <Link href={`/admin/categorias/${c.id}`}>{c.name}</Link>
                    </td>
                    <td className="muted">{c.slug}</td>
                    <td className="num">{c._count.products}</td>
                    <td>
                      <YesNo value={c.active} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section className="card">
          <h2>Nueva categoría</h2>
          <CategoryForm />
        </section>
      </div>
    </>
  );
}
