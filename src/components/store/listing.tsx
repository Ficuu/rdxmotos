import Link from "next/link";
import { getBrands, listProducts, SORT_OPTIONS, type SortKey } from "@/lib/store/catalog";
import { Breadcrumb, type Crumb } from "./breadcrumb";
import { ListingFilters } from "./listing-filters";
import { StorePagination } from "./pagination";
import { ProductGrid } from "./product-card";

interface ListingProps {
  title: string;
  description?: string | null;
  crumbs: Crumb[];
  basePath: string;
  categoryIds?: string[];
  subcategories?: { name: string; href: string }[];
  q?: string;
  brand?: string;
  sort: SortKey;
  page: number;
  emptyText: string;
}

export async function Listing(props: ListingProps) {
  const [result, brands] = await Promise.all([
    listProducts({ categoryIds: props.categoryIds, brandSlug: props.brand, q: props.q, sort: props.sort, page: props.page }),
    getBrands(),
  ]);
  return (
    <div className="container listing">
      <Breadcrumb items={props.crumbs} />
      <header className="listing-header">
        <div>
          <h1>{props.title}</h1>
          {props.description && <p className="muted">{props.description}</p>}
          <p className="listing-count muted">
            {result.total === 1 ? "1 producto" : `${result.total} productos`}
          </p>
        </div>
        <ListingFilters
          sort={props.sort}
          sortOptions={SORT_OPTIONS}
          brand={props.brand}
          brands={brands.map((b) => ({ value: b.slug, label: b.name }))}
          q={props.q}
        />
      </header>
      {props.subcategories && props.subcategories.length > 0 && (
        <nav aria-label="Subcategorías" className="subcategories">
          {props.subcategories.map((s) => (
            <Link key={s.href} href={s.href} className="chip">
              {s.name}
            </Link>
          ))}
        </nav>
      )}
      {result.products.length > 0 ? (
        <ProductGrid products={result.products} priorityCount={4} headingLevel={2} />
      ) : (
        <p className="empty-state">{props.emptyText}</p>
      )}
      <StorePagination
        page={props.page}
        pages={result.pages}
        basePath={props.basePath}
        params={{ q: props.q, marca: props.brand, orden: props.sort === "relevancia" ? undefined : props.sort }}
      />
    </div>
  );
}
