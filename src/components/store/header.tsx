import Image from "next/image";
import Link from "next/link";
import type { CategoryNode } from "@/lib/store/catalog";
import { CartLink } from "./cart-link";
import { ChevronIcon, MenuIcon, SearchIcon, WhatsAppIcon } from "./icons";
import { MobileMenuCloser } from "./mobile-menu-closer";

export function Header({
  categories,
  brands,
  whatsapp,
}: {
  categories: CategoryNode[];
  brands: { name: string; slug: string }[];
  /** En celular y tablet WhatsApp va en la cabecera en lugar del botón flotante. */
  whatsapp: string | null;
}) {
  return (
    <header className="site-header">
      <div className="container header-inner">
        <details className="mobile-menu" id="mobile-menu">
          <summary aria-label="Menú">
            <MenuIcon />
          </summary>
          <MobileMenuCloser />
          <nav aria-label="Menú principal (celular)" className="mobile-nav">
            <Link href="/">Inicio</Link>
            <Link href="/productos">Todos los productos</Link>
            {categories.map((c) => (
              <div key={c.id}>
                <Link href={`/productos/${c.slug}`}>{c.name}</Link>
                {c.children.map((child) => (
                  <Link key={child.id} href={`/productos/${c.slug}/${child.slug}`} className="mobile-nav-child">
                    {child.name}
                  </Link>
                ))}
              </div>
            ))}
            <Link href="/seguimiento">Seguí tu pedido</Link>
            <Link href="/contacto">Contacto</Link>
          </nav>
        </details>

        <Link href="/" className="header-logo">
          <Image src="/brand/logo.webp" alt="RDX Motos — inicio" width={160} height={64} priority />
        </Link>

        <nav aria-label="Menú principal" className="main-nav">
          <Link href="/">Inicio</Link>
          <div className="nav-dropdown">
            <Link href="/productos" className="nav-dropdown-trigger">
              Productos <ChevronIcon size={14} />
            </Link>
            <div className="nav-dropdown-panel">
              <div className="nav-dropdown-col">
                <Link href="/productos" className="nav-dropdown-all">
                  Ver todos
                </Link>
                {categories.map((c) => (
                  <div key={c.id} className="nav-dropdown-group">
                    <Link href={`/productos/${c.slug}`} className="nav-dropdown-parent">
                      {c.name}
                    </Link>
                    {c.children.map((child) => (
                      <Link key={child.id} href={`/productos/${c.slug}/${child.slug}`}>
                        {child.name}
                      </Link>
                    ))}
                  </div>
                ))}
              </div>
              {brands.length > 0 && (
                <div className="nav-dropdown-col">
                  <span className="nav-dropdown-title">Marcas</span>
                  {brands.map((b) => (
                    <Link key={b.slug} href={`/productos?marca=${b.slug}`}>
                      {b.name}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
          <Link href="/seguimiento">Seguimiento</Link>
          <Link href="/contacto">Contacto</Link>
        </nav>

        <form action="/buscar" role="search" className="header-search">
          <label htmlFor="header-q" className="visually-hidden">
            Buscar productos
          </label>
          <input id="header-q" name="q" type="search" placeholder="¿Qué estás buscando?" maxLength={100} />
          <button type="submit" aria-label="Buscar">
            <SearchIcon size={20} />
          </button>
        </form>

        {whatsapp && (
          <a href={whatsapp} className="header-whatsapp" target="_blank" rel="noopener noreferrer" aria-label="Escribinos por WhatsApp">
            <WhatsAppIcon size={22} />
          </a>
        )}
        <CartLink />
      </div>
    </header>
  );
}
