import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Listing } from "@/components/store/listing";
import { firstParam, parsePage } from "@/components/store/pagination";
import { findCategoryByPath, isActiveProductSlug, parseSort } from "@/lib/store/catalog";

type Params = Promise<{ categoria: string[] }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { categoria } = await params;
  const found = await findCategoryByPath(categoria);
  if (!found) return {};
  return {
    title: found.category.name,
    description: found.category.description || `${found.category.name} para moto: modelos, colores, talles y precios.`,
    alternates: { canonical: `/productos/${categoria.join("/")}` },
  };
}

export default async function CategoryPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const [{ categoria }, sp] = await Promise.all([params, searchParams]);
  const found = await findCategoryByPath(categoria);
  if (!found) {
    // En la tienda anterior los productos estaban en /productos/<slug>: se redirigen a la ficha.
    if (categoria.length === 1 && (await isActiveProductSlug(categoria[0]!))) permanentRedirect(`/producto/${categoria[0]}`);
    notFound();
  }
  const { category, parent } = found;
  const basePath = `/productos/${categoria.join("/")}`;
  const children = "children" in category ? category.children : [];
  return (
    <Listing
      title={category.name}
      description={category.description}
      crumbs={[
        { label: "Productos", href: "/productos" },
        ...(parent ? [{ label: parent.name, href: `/productos/${parent.slug}` }] : []),
        { label: category.name },
      ]}
      basePath={basePath}
      categoryIds={found.ids}
      subcategories={children.map((c) => ({ name: c.name, href: `${basePath}/${c.slug}` }))}
      brand={firstParam(sp.marca) || undefined}
      sort={parseSort(firstParam(sp.orden))}
      page={parsePage(sp.pagina)}
      emptyText="Todavía no hay productos en esta categoría."
    />
  );
}
