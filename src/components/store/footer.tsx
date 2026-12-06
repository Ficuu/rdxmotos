import Link from "next/link";
import { formatARS } from "@/lib/money";
import type { PublicSettings } from "@/lib/store/settings";
import { whatsappLink } from "@/lib/store/settings";

export function Footer({ settings, pages }: { settings: PublicSettings; pages: { slug: string; title: string }[] }) {
  const wa = whatsappLink(settings.whatsapp);
  const year = new Date().getFullYear();
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <section>
          <h2>Navegación</h2>
          <ul>
            <li>
              <Link href="/">Inicio</Link>
            </li>
            <li>
              <Link href="/productos">Productos</Link>
            </li>
            <li>
              <Link href="/seguimiento">Seguí tu pedido</Link>
            </li>
            <li>
              <Link href="/contacto">Contacto</Link>
            </li>
            <li>
              <Link href="/arrepentimiento">Botón de arrepentimiento</Link>
            </li>
            {pages.map((p) => (
              <li key={p.slug}>
                <Link href={`/paginas/${p.slug}`}>{p.title}</Link>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2>Medios de pago</h2>
          <ul>
            <li>
              Transferencia bancaria
              {settings.transferDiscountPercent && ` (${settings.transferDiscountPercent}% OFF)`}
            </li>
            {settings.cashEnabled && (
              <li>
                Efectivo al retirar en el local
                {settings.cashDiscountPercent && ` (${settings.cashDiscountPercent}% OFF)`}
              </li>
            )}
          </ul>
        </section>
        <section>
          <h2>Formas de envío</h2>
          <ul>
            <li>Correo Argentino a domicilio</li>
            {settings.pickup && <li>Retiro en el local</li>}
            {settings.freeShippingThreshold !== null && <li>Envío gratis desde {formatARS(settings.freeShippingThreshold)}</li>}
          </ul>
        </section>
        <section>
          <h2>Contactanos</h2>
          <ul>
            {wa && (
              <li>
                <a href={wa} target="_blank" rel="noopener noreferrer">
                  WhatsApp
                </a>
              </li>
            )}
            {settings.phone && (
              <li>
                <a href={`tel:${settings.phone.replace(/[^\d+]/g, "")}`}>{settings.phone}</a>
              </li>
            )}
            {settings.email && (
              <li>
                <a href={`mailto:${settings.email}`}>{settings.email}</a>
              </li>
            )}
            {settings.city && <li>{settings.city}</li>}
          </ul>
          {(settings.instagram || settings.facebook) && (
            <div className="footer-social">
              {settings.instagram && (
                <a href={settings.instagram} target="_blank" rel="noopener noreferrer">
                  Instagram
                </a>
              )}
              {settings.facebook && (
                <a href={settings.facebook} target="_blank" rel="noopener noreferrer">
                  Facebook
                </a>
              )}
            </div>
          )}
        </section>
      </div>
      <div className="footer-legal">
        <div className="container">
          © {year} {settings.storeName}. Todos los derechos reservados.
        </div>
      </div>
    </footer>
  );
}
