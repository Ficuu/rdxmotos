import Link from "next/link";
import type { ReactNode } from "react";

/** Aviso junto a un formulario que pide datos personales (Ley 25.326, art. 6). */
export function PrivacyNote({ children, policyPublished }: { children: ReactNode; policyPublished: boolean }) {
  return (
    <p className="field-hint privacy-note">
      {children}{" "}
      {policyPublished && (
        <>
          Más información en la <Link href="/paginas/politica-de-privacidad">política de privacidad</Link>.
        </>
      )}
    </p>
  );
}
