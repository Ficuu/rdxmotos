import Link from "next/link";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";
import { Empty, PageHeader, YesNo } from "../_components/ui";
import { BrandForm } from "./brand-form";

export const metadata: Metadata = { title: "Marcas" };

export default async function BrandsPage() {
  await requireAdmin();
  const brands = await db().brand.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { products: true } } } });
  return (
    <>
      <PageHeader title="Marcas" />
      <div className="admin-grid">
        <section className="card">
          {brands.length === 0 ? (
            <Empty>Todavía no hay marcas.</Empty>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th aria-label="Logo" />
                  <th>Nombre</th>
                  <th className="num">Productos</th>
                  <th>Activa</th>
                </tr>
              </thead>
              <tbody>
                {brands.map((b) => (
                  <tr key={b.id}>
                    <td>{b.logoUrl ? <img className="thumb" src={b.logoUrl} alt="" width={48} height={48} /> : <span className="thumb" />}</td>
                    <td>
                      <Link href={`/admin/marcas/${b.id}`}>{b.name}</Link>
                    </td>
                    <td className="num">{b._count.products}</td>
                    <td>
                      <YesNo value={b.active} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section className="card">
          <h2>Nueva marca</h2>
          <BrandForm />
        </section>
      </div>
    </>
  );
}
