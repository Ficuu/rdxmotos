import type { Metadata } from "next";
import Link from "next/link";
import { HeroCarousel } from "@/components/store/hero-carousel";
import { BENEFIT_ICONS } from "@/components/store/icons";
import { Newsletter } from "@/components/store/newsletter";
import { ProductGrid } from "@/components/store/product-card";
import { db } from "@/lib/db";
import { featuredProducts, getPublicSettings, listProducts } from "@/lib/store/catalog";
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
  const [settings, slides, featured, privacyPublished] = await Promise.all([
    getPublicSettings(),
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

  return (
    <>
      <h1 className="visually-hidden">{settings.storeName}: cascos e indumentaria para moto</h1>
      <HeroCarousel slides={slides} />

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

      <section className="container home-section" aria-labelledby="destacados">
        <h2 id="destacados" className="section-title">
          Destacados
        </h2>
        {products.length > 0 ? (
          <>
            <ProductGrid products={products} priorityCount={slides.length ? 0 : 4} />
            <p className="home-more">
              <Link href="/productos" className="btn btn-secondary">
                Ver todos los productos
              </Link>
            </p>
          </>
        ) : (
          <p className="empty-state">Pronto vas a ver nuestros productos acá.</p>
        )}
      </section>

      <Newsletter privacyPublished={privacyPublished} />
    </>
  );
}
