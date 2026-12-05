import Link from "next/link";
import type { Metadata } from "next";
import { TagBadge } from "@/components/ui/tag-badge";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";
import { Empty, PageHeader, YesNo } from "../_components/ui";
import { TagForm } from "./tag-form";

export const metadata: Metadata = { title: "Tags" };

export default async function TagsPage() {
  await requireAdmin();
  const tags = await db().tag.findMany({
    orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
    include: { promotion: { select: { name: true } }, _count: { select: { products: true } } },
  });
  return (
    <>
      <PageHeader title="Tags" />
      <p className="muted">
        Los tags marcan productos: un círculo sobre la imagen (“2X1”) o un texto debajo del precio. Si tienen una promoción asociada, los productos con el tag entran en ella.
      </p>
      <div className="admin-grid">
        <section className="card">
          {tags.length === 0 ? (
            <Empty>Todavía no hay tags.</Empty>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Tag</th>
                  <th>Tipo</th>
                  <th>Promoción</th>
                  <th className="num">Productos</th>
                  <th>Activo</th>
                </tr>
              </thead>
              <tbody>
                {tags.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <Link href={`/admin/tags/${t.id}`} className="tag-link">
                        {t.type === "BADGE" ? <TagBadge tag={t} /> : <span style={{ color: t.bgColor, fontWeight: 700 }}>{t.label}</span>}
                      </Link>
                    </td>
                    <td>{t.type === "BADGE" ? "Círculo" : "Texto"}</td>
                    <td>{t.promotion?.name ?? <span className="muted">—</span>}</td>
                    <td className="num">{t._count.products}</td>
                    <td>
                      <YesNo value={t.active} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section className="card">
          <h2>Nuevo tag</h2>
          <TagForm />
        </section>
      </div>
    </>
  );
}
