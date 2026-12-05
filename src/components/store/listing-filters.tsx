"use client";

import type { ChangeEvent } from "react";

interface Option {
  value: string;
  label: string;
}

/** Filtros por GET: cambian la URL al elegir una opción (sin JS, con el botón "Aplicar"). */
export function ListingFilters({
  sort,
  sortOptions,
  brand,
  brands,
  q,
}: {
  sort: string;
  sortOptions: Option[];
  brand?: string;
  brands: Option[];
  q?: string;
}) {
  const submit = (e: ChangeEvent<HTMLSelectElement>) => e.currentTarget.form?.requestSubmit();
  return (
    <form className="listing-filters" method="get">
      {q && <input type="hidden" name="q" value={q} />}
      {brands.length > 0 && (
        <div className="listing-filter">
          <label htmlFor="filtro-marca">Marca</label>
          <select id="filtro-marca" name="marca" className="select" defaultValue={brand ?? ""} onChange={submit}>
            <option value="">Todas</option>
            {brands.map((b) => (
              <option key={b.value} value={b.value}>
                {b.label}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="listing-filter">
        <label htmlFor="filtro-orden">Ordenar por</label>
        <select id="filtro-orden" name="orden" className="select" defaultValue={sort} onChange={submit}>
          {sortOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      <noscript>
        <button type="submit" className="btn btn-outline btn-sm">
          Aplicar
        </button>
      </noscript>
    </form>
  );
}
