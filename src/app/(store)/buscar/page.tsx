import type { Metadata } from "next";
import { Listing } from "@/components/store/listing";
import { firstParam, parsePage } from "@/components/store/pagination";
import { parseSort } from "@/lib/store/catalog";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const q = (firstParam((await searchParams).q) ?? "").trim().slice(0, 100);
  return { title: q ? `Resultados para “${q}”` : "Buscar", robots: { index: false, follow: true } };
}

export default async function SearchPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const q = (firstParam(sp.q) ?? "").trim().slice(0, 100);
  if (!q) {
    return (
      <div className="container listing">
        <h1>Buscar</h1>
        <form action="/buscar" role="search" className="search-page-form">
          <label htmlFor="buscar-q" className="visually-hidden">
            Buscar productos
          </label>
          <input id="buscar-q" name="q" type="search" className="input" placeholder="Casco, campera, guantes…" maxLength={100} />
          <button type="submit" className="btn btn-primary">
            Buscar
          </button>
        </form>
      </div>
    );
  }
  return (
    <Listing
      title={`Resultados para “${q}”`}
      crumbs={[{ label: "Búsqueda" }]}
      basePath="/buscar"
      q={q}
      brand={firstParam(sp.marca) || undefined}
      sort={parseSort(firstParam(sp.orden))}
      page={parsePage(sp.pagina)}
      emptyText="No encontramos productos con esa búsqueda. Probá con otras palabras."
    />
  );
}
