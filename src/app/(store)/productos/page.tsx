import type { Metadata } from "next";
import { Listing } from "@/components/store/listing";
import { firstParam, parsePage } from "@/components/store/pagination";
import { parseSort } from "@/lib/store/catalog";

export const metadata: Metadata = {
  title: "Productos",
  description: "Todos los cascos, indumentaria y accesorios para moto, con precios, colores y talles disponibles.",
  alternates: { canonical: "/productos" },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function ProductsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  return (
    <Listing
      title="Todos los productos"
      crumbs={[{ label: "Productos" }]}
      basePath="/productos"
      brand={firstParam(sp.marca) || undefined}
      sort={parseSort(firstParam(sp.orden))}
      page={parsePage(sp.pagina)}
      emptyText="No hay productos para mostrar con estos filtros."
    />
  );
}
