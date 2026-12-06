"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const GROUPS = [
  {
    title: "Ventas",
    links: [
      { href: "/admin", label: "Resumen", exact: true },
      { href: "/admin/pedidos", label: "Pedidos" },
      { href: "/admin/arrepentimientos", label: "Arrepentimientos" },
    ],
  },
  {
    title: "Catálogo",
    links: [
      { href: "/admin/productos", label: "Productos" },
      { href: "/admin/categorias", label: "Categorías" },
      { href: "/admin/marcas", label: "Marcas" },
      { href: "/admin/tags", label: "Tags" },
      { href: "/admin/promociones", label: "Promociones" },
    ],
  },
  {
    title: "Tienda",
    links: [
      { href: "/admin/slides", label: "Carrusel" },
      { href: "/admin/paginas", label: "Páginas" },
      { href: "/admin/suscriptores", label: "Suscriptores" },
      { href: "/admin/configuracion", label: "Configuración" },
    ],
  },
];

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav className="admin-nav" aria-label="Panel">
      {GROUPS.map((group) => (
        <div key={group.title}>
          <div className="admin-nav-group">{group.title}</div>
          {group.links.map((link) => {
            const active = "exact" in link && link.exact ? pathname === link.href : pathname.startsWith(link.href);
            return (
              <Link key={link.href} href={link.href} aria-current={active ? "page" : undefined}>
                {link.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
