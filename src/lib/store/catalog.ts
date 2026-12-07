import "server-only";
import { cache } from "react";
import type { Prisma } from "@/generated/prisma/client";
import type { TagView } from "@/components/ui/tag-badge";
import { db } from "@/lib/db";
import { toCents, type Cents } from "@/lib/money";
import { loadSettings } from "@/lib/pricing/load";
import { toPublicSettings } from "@/lib/store/settings";
import { visibleTags } from "@/lib/store/tags";
import { isSlug } from "@/lib/validation/params";

export const PAGE_SIZE = 24;

export const getPublicSettings = cache(async () => toPublicSettings(await loadSettings(db())));

const tagSelect = {
  where: { active: true },
  orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
  select: {
    id: true,
    label: true,
    type: true,
    bgColor: true,
    textColor: true,
    active: true,
    promotion: { select: { active: true, startsAt: true, endsAt: true } },
  },
} satisfies Prisma.Product$tagsArgs;

const cardInclude = {
  images: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }], take: 2, select: { url: true, alt: true } },
  variants: { where: { active: true }, select: { stock: true } },
  tags: tagSelect,
  brand: { select: { name: true } },
} satisfies Prisma.ProductInclude;

type CardRow = Prisma.ProductGetPayload<{ include: typeof cardInclude }>;

export interface ProductCardView {
  id: string;
  slug: string;
  name: string;
  brand: string | null;
  price: Cents;
  compareAt: Cents | null;
  image: { url: string; alt: string } | null;
  hoverImage: { url: string; alt: string } | null;
  tags: TagView[];
  inStock: boolean;
}

function toCard(p: CardRow, now: Date): ProductCardView {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    brand: p.brand?.name ?? null,
    price: toCents(p.price),
    compareAt: p.compareAtPrice ? toCents(p.compareAtPrice) : null,
    image: p.images[0] ? { url: p.images[0].url, alt: p.images[0].alt || p.name } : null,
    hoverImage: p.images[1] ? { url: p.images[1].url, alt: p.images[1].alt || p.name } : null,
    tags: visibleTags(p.tags, now),
    inStock: p.variants.some((v) => v.stock > 0),
  };
}

export const getCategoryTree = cache(async () => {
  const categories = await db().category.findMany({
    where: { active: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, slug: true, parentId: true, description: true },
  });
  const roots = categories.filter((c) => !c.parentId);
  return roots.map((r) => ({ ...r, children: categories.filter((c) => c.parentId === r.id) }));
});

export type CategoryNode = Awaited<ReturnType<typeof getCategoryTree>>[number];

export const getBrands = cache(() =>
  db().brand.findMany({ where: { active: true, products: { some: { active: true } } }, orderBy: { name: "asc" }, select: { id: true, name: true, slug: true } }),
);

export type SortKey = "relevancia" | "precio-asc" | "precio-desc" | "nuevos";
export const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "relevancia", label: "Destacados" },
  { value: "precio-asc", label: "Menor precio" },
  { value: "precio-desc", label: "Mayor precio" },
  { value: "nuevos", label: "Más nuevos" },
];

export function parseSort(raw: string | undefined): SortKey {
  return SORT_OPTIONS.some((o) => o.value === raw) ? (raw as SortKey) : "relevancia";
}

const ORDER_BY: Record<SortKey, Prisma.ProductOrderByWithRelationInput[]> = {
  relevancia: [{ featured: "desc" }, { sortOrder: "asc" }, { createdAt: "desc" }],
  "precio-asc": [{ price: "asc" }, { createdAt: "desc" }],
  "precio-desc": [{ price: "desc" }, { createdAt: "desc" }],
  nuevos: [{ createdAt: "desc" }],
};

/** Palabras de búsqueda: cada una tiene que aparecer en el nombre, la descripción o la marca. */
export function searchWhere(q: string): Prisma.ProductWhereInput {
  const words = q
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0)
    .slice(0, 6)
    .map((w) => w.slice(0, 40));
  return {
    AND: words.map((w) => ({
      OR: [
        { name: { contains: w, mode: "insensitive" } },
        { description: { contains: w, mode: "insensitive" } },
        { brand: { name: { contains: w, mode: "insensitive" } } },
      ],
    })),
  };
}

export interface ListFilters {
  categoryIds?: string[];
  brandSlug?: string;
  q?: string;
  sort: SortKey;
  page: number;
}

export async function listProducts(filters: ListFilters, now = new Date()) {
  const where: Prisma.ProductWhereInput = {
    active: true,
    ...(filters.categoryIds && { categories: { some: { id: { in: filters.categoryIds } } } }),
    ...(isSlug(filters.brandSlug) && { brand: { slug: filters.brandSlug, active: true } }),
    ...(filters.q && searchWhere(filters.q)),
  };
  const [rows, total] = await Promise.all([
    db().product.findMany({ where, orderBy: ORDER_BY[filters.sort], skip: (filters.page - 1) * PAGE_SIZE, take: PAGE_SIZE, include: cardInclude }),
    db().product.count({ where }),
  ]);
  return { products: rows.map((r) => toCard(r, now)), total, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export async function featuredProducts(limit = 12, now = new Date()): Promise<ProductCardView[]> {
  const rows = await db().product.findMany({
    where: { active: true, featured: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    take: limit,
    include: cardInclude,
  });
  return rows.map((r) => toCard(r, now));
}

/** true si hay un producto activo con ese slug (para redirigir las URLs de producto de la tienda anterior). */
export async function isActiveProductSlug(slug: string): Promise<boolean> {
  if (!isSlug(slug)) return false;
  return (await db().product.count({ where: { slug, active: true } })) > 0;
}

export const getProductBySlug = cache(async (slug: string) => {
  if (!isSlug(slug)) return null;
  const p = await db().product.findFirst({
    where: { slug, active: true },
    include: {
      brand: { select: { name: true, slug: true } },
      categories: { where: { active: true }, select: { name: true, slug: true, parent: { select: { name: true, slug: true } } }, take: 1 },
      images: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }], select: { id: true, url: true, alt: true, color: true } },
      variants: {
        where: { active: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        select: { id: true, color: true, size: true, stock: true, price: true },
      },
      tags: tagSelect,
    },
  });
  if (!p) return null;
  const now = new Date();
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    description: p.description,
    brand: p.brand,
    category: p.categories[0] ?? null,
    price: toCents(p.price),
    compareAt: p.compareAtPrice ? toCents(p.compareAtPrice) : null,
    images: p.images.map((i) => ({ ...i, alt: i.alt || p.name })),
    variants: p.variants.map((v) => ({ id: v.id, color: v.color, size: v.size, stock: v.stock, price: v.price ? toCents(v.price) : null })),
    tags: visibleTags(p.tags, now),
  };
});

export type ProductDetail = NonNullable<Awaited<ReturnType<typeof getProductBySlug>>>;

/** Busca una categoría por su ruta (`cascos` o `cascos/integrales`) e incluye a sus hijas. */
export async function findCategoryByPath(path: string[]) {
  const tree = await getCategoryTree();
  if (path.length === 0 || path.length > 2) return null;
  const root = tree.find((c) => c.slug === path[0]);
  if (!root) return null;
  if (path.length === 1) return { category: root, parent: null, ids: [root.id, ...root.children.map((c) => c.id)] };
  const child = root.children.find((c) => c.slug === path[1]);
  return child ? { category: child, parent: root, ids: [child.id] } : null;
}
