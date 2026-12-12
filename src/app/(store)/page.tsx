import type { Metadata } from "next";
import Link from "next/link";
import { HeroCarousel } from "@/components/store/hero-carousel";
import { ArrowIcon, BENEFIT_ICONS } from "@/components/store/icons";
import { Newsletter } from "@/components/store/newsletter";
import { ProductGrid } from "@/components/store/product-card";
import { db } from "@/lib/db";
import { featuredProducts, getCategoryTree, getPublicSettings, listProducts } from "@/lib/store/catalog";
import { isPrivacyPolicyPublished } from "@/lib/store/pages";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getPublicSettings();
  const payment = settings.cashEnabled ? "Pagá por transferencia o en efectivo al retirar en el local." : "Pagá por transferencia bancaria.";
  return {
    description: `Tienda online de ${settings.storeName}: cascos, indumentaria y accesorios para moto con envíos a todo el país. ${payment}`,
    alternates: { canonical: "/" },
  };
}

export default async function HomePage() {
  const [settings, categories, slides, featured, privacyPublished] = await Promise.all([
    getPublicSettings(),
    getCategoryTree(),
    db().heroSlide.findMany({
      where: { active: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, imageUrl: true, mobileImageUrl: true, alt: true, linkUrl: true },
    }),
    featuredProducts(12),
    isPrivacyPolicyPublished(),
  ]);
  // Sin destacados cargados, se muestran los más nuevos para que la home no quede vacía.
  const products = featured.length > 0 ? featured : (await listProducts({ sort: "nuevos", page: 1 })).products.slice(0, 12);
  const tiles = categories.slice(0, 3);
  const transfer = settings.transferDiscountPercent;

  return (
    <>
      <h1 className="visually-hidden">{settings.storeName}: cascos e indumentaria para moto</h1>
      {slides.length > 0 && (
        <div className="container hero-wrap">
          <HeroCarousel slides={slides} />
        </div>
      )}

      <section className="benefits" aria-label="Beneficios">
        <div className="container benefits-grid">
          {settings.benefits.map((b, i) => {
            const Icon = BENEFIT_ICONS[i % BENEFIT_ICONS.length] ?? BENEFIT_ICONS[0]!;
            return (
              <div key={`${b.title}-${i}`} className="benefit">
                <Icon size={36} />
                <div>
                  <h2 className="benefit-title">{b.title}</h2>
                  {b.text && <p>{b.text}</p>}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {tiles.length > 0 && (
        <section className="container home-section" aria-labelledby="categorias">
          <div className="section-head">
            <h2 id="categorias" className="section-title">
              Elegí por categoría
            </h2>
          </div>
          <ul className="category-tiles">
            {tiles.map((c) => (
              <li key={c.id} className="category-tile">
                <h3 className="category-tile-name">{c.name}</h3>
                {c.children.length > 0 && <p className="category-tile-children">{c.children.map((child) => child.name).join(" · ")}</p>}
                <Link href={`/productos/${c.slug}`} className="category-tile-cta stretched-link">
                  Ver {c.name.toLowerCase()} <ArrowIcon size={18} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="container home-section" aria-labelledby="destacados">
        <div className="section-head">
          <h2 id="destacados" className="section-title">
            Destacados
          </h2>
          {products.length > 0 && (
            <p className="home-more">
              <Link href="/productos" className="section-link">
                Ver todos los productos <ArrowIcon size={18} />
              </Link>
            </p>
          )}
        </div>
        {products.length > 0 ? (
          <ProductGrid products={products} priorityCount={slides.length ? 0 : 4} />
        ) : (
          <p className="empty-state">Pronto vas a ver nuestros productos acá.</p>
        )}
      </section>

      {transfer && (
        <section className="container transfer-band" aria-labelledby="transferencia">
          <div className="transfer-band-inner">
            <div>
              <h2 id="transferencia">{transfer}% OFF pagando con transferencia</h2>
              <p>
                El descuento se aplica solo en el checkout.
                {settings.cashEnabled && settings.cashDiscountPercent && ` En efectivo al retirar en el local: ${settings.cashDiscountPercent}% OFF.`}
              </p>
            </div>
            <Link href="/productos" className="btn">
              Ver productos
            </Link>
          </div>
        </section>
      )}

      <Newsletter privacyPublished={privacyPublished} />
    </>
  );
}
