import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumb } from "@/components/store/breadcrumb";
import { ProductPurchase } from "@/components/store/product-purchase";
import { env } from "@/lib/env";
import { Markdown, markdownToText } from "@/lib/markdown";
import { formatARS, fromCents } from "@/lib/money";
import { getProductBySlug, getPublicSettings } from "@/lib/store/catalog";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const product = await getProductBySlug((await params).slug);
  if (!product) return {};
  const description = product.description ? markdownToText(product.description) : `${product.name} en RDX Motos.`;
  const image = product.images[0];
  return {
    title: product.name,
    description,
    alternates: { canonical: `/producto/${product.slug}` },
    openGraph: { title: product.name, description, type: "website", images: image ? [{ url: image.url, alt: image.alt }] : undefined },
  };
}

/** JSON-LD seguro dentro de <script>: se escapa "<" para que el texto no pueda cerrar la etiqueta. */
function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export default async function ProductPage({ params }: { params: Params }) {
  const [product, settings] = await Promise.all([getProductBySlug((await params).slug), getPublicSettings()]);
  if (!product) notFound();

  const crumbs = [
    { label: "Productos", href: "/productos" },
    ...(product.category?.parent ? [{ label: product.category.parent.name, href: `/productos/${product.category.parent.slug}` }] : []),
    ...(product.category
      ? [
          {
            label: product.category.name,
            href: product.category.parent ? `/productos/${product.category.parent.slug}/${product.category.slug}` : `/productos/${product.category.slug}`,
          },
        ]
      : []),
    { label: product.name },
  ];

  const inStock = product.variants.some((v) => v.stock > 0);
  const absolute = (path: string) => new URL(path, env().APP_URL).toString();
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    url: absolute(`/producto/${product.slug}`),
    description: product.description ? markdownToText(product.description, 500) : undefined,
    image: product.images.map((i) => absolute(i.url)),
    brand: product.brand ? { "@type": "Brand", name: product.brand.name } : undefined,
    offers: {
      "@type": "Offer",
      priceCurrency: "ARS",
      price: fromCents(product.price),
      availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };

  return (
    <div className="container product-page">
      <Breadcrumb items={crumbs} />
      <ProductPurchase
        name={product.name}
        price={product.price}
        compareAt={product.compareAt}
        images={product.images}
        variants={product.variants}
        tags={product.tags}
        header={
          <>
            {product.brand && (
              <p className="product-brand">
                <Link href={`/productos?marca=${product.brand.slug}`}>{product.brand.name}</Link>
              </p>
            )}
            <h1 className="product-title">{product.name}</h1>
          </>
        }
        details={
          <>
            <ul className="product-perks">
              <li>
                Envío a todo el país por Correo Argentino
                {settings.freeShippingThreshold !== null && <> — gratis desde {formatARS(settings.freeShippingThreshold)}</>}
              </li>
              {settings.pickup && <li>Retiro sin cargo en el local</li>}
              <li>
                Pagá con transferencia{settings.cashEnabled && " o en efectivo al retirar"}
              </li>
            </ul>
            {product.description && (
              <section className="product-description" aria-labelledby="descripcion">
                <h2 id="descripcion">Descripción</h2>
                <Markdown source={product.description} className="prose" />
              </section>
            )}
          </>
        }
      />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structuredData) }} />
    </div>
  );
}
