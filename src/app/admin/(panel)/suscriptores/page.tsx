import type { Metadata } from "next";
import { firstParam } from "@/components/store/pagination";
import { requireAdmin } from "@/lib/auth/admin";
import { formatDateTime } from "@/lib/dates";
import { db } from "@/lib/db";
import { ConfirmButton } from "../_components/confirm-button";
import { Empty, PageHeader, Pagination, pageNumber } from "../_components/ui";
import { deleteSubscriberAction } from "./actions";

export const metadata: Metadata = { title: "Suscriptores" };

const PAGE_SIZE = 50;

export default async function SubscribersPage({ searchParams }: { searchParams: Promise<{ pagina?: string; q?: string | string[] }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const page = pageNumber(sp.pagina);
  // Un parámetro repetido llega como lista: se usa el primero.
  const q = firstParam(sp.q)?.trim().slice(0, 100) || undefined;
  const where = { unsubscribedAt: null, ...(q && { email: { contains: q, mode: "insensitive" as const } }) };
  const [subscribers, total] = await Promise.all([
    db().newsletterSubscriber.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    db().newsletterSubscriber.count({ where }),
  ]);
  return (
    <>
      <PageHeader
        title="Suscriptores del newsletter"
        actions={
          <a className="btn btn-secondary" href="/admin/suscriptores/csv" download>
            Descargar CSV
          </a>
        }
      />
      <p className="muted">{total} suscriptores. El CSV sirve para importarlos en la herramienta de email que uses.</p>
      <form className="toolbar" role="search">
        <div className="field">
          <label htmlFor="q" className="visually-hidden">
            Buscar
          </label>
          <input id="q" name="q" className="input" defaultValue={q} placeholder="Buscar email" />
        </div>
        <button type="submit" className="btn btn-secondary">
          Buscar
        </button>
      </form>
      <section className="card">
        {subscribers.length === 0 ? (
          <Empty>Todavía no hay suscriptores.</Empty>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Email</th>
                <th>Nombre</th>
                <th>Alta</th>
                <th aria-label="Eliminar" />
              </tr>
            </thead>
            <tbody>
              {subscribers.map((s) => (
                <tr key={s.id}>
                  <td>{s.email}</td>
                  <td>{s.name ?? <span className="muted">—</span>}</td>
                  <td>{formatDateTime(s.createdAt)}</td>
                  <td>
                    <ConfirmButton action={deleteSubscriberAction.bind(null, s.id)} confirm={`¿Eliminar a ${s.email}?`}>
                      Eliminar
                    </ConfirmButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <Pagination page={page} pages={Math.ceil(total / PAGE_SIZE)} params={{ q }} />
    </>
  );
}
