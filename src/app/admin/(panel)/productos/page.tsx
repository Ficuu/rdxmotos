import Link from "next/link";
import type { Metadata } from "next";
import type { Prisma } from "@/generated/prisma/client";
import { Price } from "@/components/ui/price";
import { firstParam } from "@/components/store/pagination";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";
import { toCents } from "@/lib/money";
import { Empty, PageHeader, Pagination, pageNumber, YesNo } from "../_components/ui";

export const metadata: Metadata = { title: "Productos" };

const PAGE_SIZE = 30;

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ q?: string | string[]; pagina?: string; ver?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  // Un parámetro repetido llega como lista: se usa el primero.
  const q = firstParam(sp.q)?.trim().slice(0, 100) || undefined;
  const page = pageNumber(sp.pagina);
  const filter = sp.ver === "inactivos" || sp.ver === "sin-stock" ? sp.ver : undefined;

  const where: Prisma.ProductWhereInput = {
    ...(q && {
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { slug: { contains: q.toLowerCase() } },
        { variants: { some: { sku: { equals: q, mode: "insensitive" } } } },
      ],
    }),
    ...(filter === "inactivos" && { active: false }),
    ...(filter === "sin-stock" && { variants: { none: { active: true, stock: { gt: 0 } } } }),
  };

  const [products, total] = await Promise.all([
    db().product.findMany({
      where,
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        brand: { select: { name: true } },
        images: { orderBy: { sortOrder: "asc" }, take: 1 },
        variants: { where: { active: true }, select: { stock: true } },
        tags: { select: { id: true, label: true, bgColor: true, textColor: true } },
      },
    }),
    db().product.count({ where }),
  ]);

  return (
    <>
      <PageHeader
        title="Productos"
        actions={
          <Link className="btn btn-primary" href="/admin/productos/nuevo">
            Nuevo producto
          </Link>
        }
      />
      <form className="toolbar" role="search">
        <div className="field">
          <label htmlFor="q" className="visually-hidden">
            Buscar
          </label>
          <input id="q" name="q" className="input" defaultValue={q} placeholder="Nombre o SKU" />
        </div>
        <div className="field">
          <label htmlFor="ver" className="visually-hidden">
            Mostrar
          </label>
          <select id="ver" name="ver" className="select" defaultValue={filter ?? ""}>
            <option value="">Todos</option>
            <option value="inactivos">Ocultos</option>
            <option value="sin-stock">Sin stock</option>
          </select>
        </div>
        <button type="submit" className="btn btn-secondary">
          Filtrar
        </button>
      </form>
      {products.length === 0 ? (
        <Empty>{q || filter ? "No hay productos con ese filtro." : "Todavía no cargaste productos."}</Empty>
      ) : (
        <div className="card table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th aria-label="Imagen" />
                <th>Producto</th>
                <th>Precio</th>
                <th className="num">Stock</th>
                <th>Visible</th>
                <th>Destacado</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const stock = p.variants.reduce((sum, v) => sum + v.stock, 0);
                return (
                  <tr key={p.id}>
                    <td>{p.images[0] ? <img className="thumb" src={p.images[0].url} alt="" width={48} height={48} /> : <span className="thumb" />}</td>
                    <td>
                      <Link href={`/admin/productos/${p.id}`}>
                        <strong>{p.name}</strong>
                      </Link>
                      <div className="muted small">
                        {[p.brand?.name, ...p.tags.map((t) => t.label)].filter(Boolean).join(" · ")}
                      </div>
                    </td>
                    <td>
                      <Price price={toCents(p.price)} compareAt={p.compareAtPrice ? toCents(p.compareAtPrice) : null} />
                    </td>
                    <td className={`num ${stock === 0 ? "text-danger" : ""}`}>{stock === 0 ? "Sin stock" : stock}</td>
                    <td>
                      <YesNo value={p.active} />
                    </td>
                    <td>
                      <YesNo value={p.featured} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={page} pages={Math.ceil(total / PAGE_SIZE)} params={{ q, ver: filter }} />
    </>
  );
}
