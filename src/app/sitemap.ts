import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = env().APP_URL;
  const [products, categories, pages] = await Promise.all([
    db().product.findMany({ where: { active: true }, select: { slug: true, updatedAt: true } }),
    db().category.findMany({ where: { active: true }, select: { slug: true, updatedAt: true, parent: { select: { slug: true, active: true } } } }),
    db().page.findMany({ where: { published: true }, select: { slug: true, updatedAt: true } }),
  ]);
  return [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    { url: `${base}/productos`, changeFrequency: "daily", priority: 0.9 },
    ...categories
      .filter((c) => !c.parent || c.parent.active)
      .map((c) => ({ url: `${base}/productos/${c.parent ? `${c.parent.slug}/` : ""}${c.slug}`, lastModified: c.updatedAt, priority: 0.8 })),
    ...products.map((p) => ({ url: `${base}/producto/${p.slug}`, lastModified: p.updatedAt, priority: 0.7 })),
    ...pages.map((p) => ({ url: `${base}/paginas/${p.slug}`, lastModified: p.updatedAt, priority: 0.3 })),
    { url: `${base}/contacto`, priority: 0.3 },
  ];
}
