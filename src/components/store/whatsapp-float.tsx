import { WhatsAppIcon } from "./icons";

export function WhatsAppFloat({ href }: { href: string }) {
  return (
    <a href={href} className="whatsapp-float" target="_blank" rel="noopener noreferrer" aria-label="Escribinos por WhatsApp">
      <WhatsAppIcon size={32} />
    </a>
  );
}
