import Link from "next/link";
import { WhatsAppIcon } from "./icons";

export function TopBar({ text, whatsapp }: { text: string | null; whatsapp: string | null }) {
  return (
    <div className="top-bar">
      <div className="container top-bar-inner">
        <p className="top-bar-text">{text}</p>
        <div className="top-bar-links">
          {/* Disp. 954/2025: link visible desde el primer acceso, con este nombre. */}
          <Link href="/arrepentimiento" className="top-bar-withdrawal">
            BOTÓN DE ARREPENTIMIENTO
          </Link>
          <Link href="/seguimiento">Seguí tu pedido</Link>
          {whatsapp && (
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="top-bar-whatsapp">
              <WhatsAppIcon size={14} /> WhatsApp
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
