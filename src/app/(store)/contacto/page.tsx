import type { Metadata } from "next";
import { WhatsAppIcon } from "@/components/store/icons";
import { getPublicSettings } from "@/lib/store/catalog";
import { whatsappLink } from "@/lib/store/settings";

export const metadata: Metadata = {
  title: "Contacto",
  description: "Escribinos o llamanos por consultas sobre productos, talles o tu pedido.",
  alternates: { canonical: "/contacto" },
};

export default async function ContactPage() {
  const settings = await getPublicSettings();
  const wa = whatsappLink(settings.whatsapp, "¡Hola! Tengo una consulta.");
  return (
    <div className="container narrow-page">
      <h1>Contacto</h1>
      <p>¿Tenés una consulta sobre un producto, un talle o tu pedido? Escribinos.</p>
      {wa && (
        <p>
          <a href={wa} className="btn btn-whatsapp" target="_blank" rel="noopener noreferrer">
            <WhatsAppIcon size={20} /> Escribinos por WhatsApp
          </a>
        </p>
      )}
      <dl className="contact-list">
        {settings.phone && (
          <div>
            <dt>Teléfono</dt>
            <dd>
              <a href={`tel:${settings.phone.replace(/[^\d+]/g, "")}`}>{settings.phone}</a>
            </dd>
          </div>
        )}
        {settings.email && (
          <div>
            <dt>Email</dt>
            <dd>
              <a href={`mailto:${settings.email}`}>{settings.email}</a>
            </dd>
          </div>
        )}
        {settings.pickup && (
          <div>
            <dt>Local</dt>
            <dd>
              {settings.pickup.address}
              {settings.pickup.hours && (
                <>
                  <br />
                  {settings.pickup.hours}
                </>
              )}
            </dd>
          </div>
        )}
        {!settings.pickup && settings.city && (
          <div>
            <dt>Ubicación</dt>
            <dd>{settings.city}</dd>
          </div>
        )}
        {settings.instagram && (
          <div>
            <dt>Instagram</dt>
            <dd>
              <a href={settings.instagram} target="_blank" rel="noopener noreferrer">
                {settings.instagram.replace(/^https?:\/\/(www\.)?/, "")}
              </a>
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}
