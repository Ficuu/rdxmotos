import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Footer } from "@/components/store/footer";
import { Header } from "@/components/store/header";
import { TopBar } from "@/components/store/top-bar";
import { WhatsAppFloat } from "@/components/store/whatsapp-float";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { getBrands, getCategoryTree, getPublicSettings } from "@/lib/store/catalog";
import { whatsappLink } from "@/lib/store/settings";
import "./store.css";

// Precios, stock y promociones cambian desde el panel: se leen en cada pedido.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getPublicSettings();
  return {
    metadataBase: new URL(env().APP_URL),
    // absolute: el layout raíz ya agrega el nombre de la tienda con su plantilla.
    title: { absolute: `${settings.storeName} · Cascos e indumentaria para moto`, template: `%s · ${settings.storeName}` },
    description: `Cascos, indumentaria y accesorios para moto en ${settings.storeName}.`,
    openGraph: { siteName: settings.storeName, locale: "es_AR", type: "website" },
  };
}

export default async function StoreLayout({ children }: { children: ReactNode }) {
  const [settings, categories, brands, pages] = await Promise.all([
    getPublicSettings(),
    getCategoryTree(),
    getBrands(),
    db().page.findMany({ where: { published: true }, orderBy: { title: "asc" }, select: { slug: true, title: true } }),
  ]);
  const wa = whatsappLink(settings.whatsapp);
  return (
    <>
      <a href="#contenido" className="skip-link">
        Saltar al contenido
      </a>
      <TopBar text={settings.promoBarText} whatsapp={wa} />
      <Header categories={categories} brands={brands} whatsapp={wa} />
      <main id="contenido" className="store-main">
        {children}
      </main>
      <Footer settings={settings} pages={pages} />
      {wa && <WhatsAppFloat href={wa} />}
    </>
  );
}
