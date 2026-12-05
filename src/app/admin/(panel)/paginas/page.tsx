import Link from "next/link";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/admin";
import { formatDateTime } from "@/lib/dates";
import { db } from "@/lib/db";
import { Empty, PageHeader, YesNo } from "../_components/ui";

export const metadata: Metadata = { title: "Páginas" };

export default async function PagesPage() {
  await requireAdmin();
  const pages = await db().page.findMany({ orderBy: { title: "asc" } });
  return (
    <>
      <PageHeader
        title="Páginas"
        actions={
          <Link className="btn btn-primary" href="/admin/paginas/nueva">
            Nueva página
          </Link>
        }
      />
      <section className="card">
        {pages.length === 0 ? (
          <Empty>No hay páginas.</Empty>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Título</th>
                <th>Dirección</th>
                <th>Modificada</th>
                <th>Publicada</th>
              </tr>
            </thead>
            <tbody>
              {pages.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link href={`/admin/paginas/${p.id}`}>{p.title}</Link>
                  </td>
                  <td className="muted">/paginas/{p.slug}</td>
                  <td>{formatDateTime(p.updatedAt)}</td>
                  <td>
                    <YesNo value={p.published} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
