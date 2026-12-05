import Link from "next/link";
import type { ReactNode } from "react";
import { ORDER_STATUS_LABELS, type OrderStatus } from "@/lib/orders/state-machine";

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={`status status-${status}`}>{ORDER_STATUS_LABELS[status]}</span>;
}

export function PageHeader({
  title,
  crumbs = [],
  actions,
}: {
  title: string;
  crumbs?: { href: string; label: string }[];
  actions?: ReactNode;
}) {
  return (
    <header className="admin-header">
      <div>
        {crumbs.length > 0 && (
          <nav className="breadcrumb" aria-label="Ubicación">
            {crumbs.map((c) => (
              <span key={c.href}>
                <a href={c.href}>{c.label}</a> /{" "}
              </span>
            ))}
          </nav>
        )}
        <h1>{title}</h1>
      </div>
      {actions && <div className="actions">{actions}</div>}
    </header>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}

/** Paginación con links que conservan los demás parámetros. */
export function Pagination({ page, pages, params }: { page: number; pages: number; params: Record<string, string | undefined> }) {
  if (pages <= 1) return null;
  const href = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) sp.set(k, v);
    sp.set("pagina", String(p));
    return `?${sp}`;
  };
  return (
    <nav className="pagination" aria-label="Páginas">
      {page > 1 ? <Link href={href(page - 1)}>← Anterior</Link> : <span />}
      <span>
        Página {page} de {pages}
      </span>
      {page < pages ? <Link href={href(page + 1)}>Siguiente →</Link> : <span />}
    </nav>
  );
}

export function pageNumber(raw: string | undefined): number {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 && n < 10_000 ? n : 1;
}

export function YesNo({ value }: { value: boolean }) {
  return <span className={value ? "yes" : "no"}>{value ? "Sí" : "No"}</span>;
}
