import Image from "next/image";
import Link from "next/link";
import { BadgeStack } from "@/components/ui/tag-badge";
import { Price } from "@/components/ui/price";
import type { ProductCardView } from "@/lib/store/catalog";

const SIZES = "(max-width: 600px) 50vw, (max-width: 1000px) 33vw, 280px";

/** headingLevel: 2 si la grilla va directo bajo el h1 de la página (listados), 3 si va dentro de una sección con h2. */
export function ProductCard({ product, priority = false, headingLevel = 3 }: { product: ProductCardView; priority?: boolean; headingLevel?: 2 | 3 }) {
  const Name = headingLevel === 2 ? "h2" : "h3";
  return (
    <article className="product-card">
      <Link href={`/producto/${product.slug}`} className="product-card-link">
        <div className="product-card-media" data-hover={product.hoverImage ? "" : undefined}>
          {product.image ? (
            <Image src={product.image.url} alt={product.image.alt} fill sizes={SIZES} priority={priority} className="product-card-img" />
          ) : (
            <span className="product-card-noimg">Sin foto</span>
          )}
          {product.hoverImage && <Image src={product.hoverImage.url} alt="" fill sizes={SIZES} className="product-card-img product-card-img-hover" />}
          <BadgeStack tags={product.tags} />
          {!product.inStock && <span className="product-card-out">Sin stock</span>}
        </div>
        <div className="product-card-body">
          {product.brand && <p className="product-card-brand">{product.brand}</p>}
          <Name className="product-card-name">{product.name}</Name>
          <Price price={product.price} compareAt={product.compareAt} />
          {product.tags
            .filter((t) => t.type === "PROMO")
            .map((t) => (
              <p key={t.id} className="product-card-promo" style={{ color: t.bgColor }}>
                {t.label}
              </p>
            ))}
        </div>
      </Link>
    </article>
  );
}

export function ProductGrid({
  products,
  priorityCount = 0,
  headingLevel = 3,
}: {
  products: ProductCardView[];
  priorityCount?: number;
  headingLevel?: 2 | 3;
}) {
  return (
    <div className="product-grid">
      {products.map((p, i) => (
        <ProductCard key={p.id} product={p} priority={i < priorityCount} headingLevel={headingLevel} />
      ))}
    </div>
  );
}
