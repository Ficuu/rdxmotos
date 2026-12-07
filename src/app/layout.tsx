import "./globals.css";
import type { Metadata } from "next";
import localFont from "next/font/local";
import { connection } from "next/server";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: { default: "RDX Motos", template: "%s · RDX Motos" },
  description: "Cascos e indumentaria para moto.",
};

/**
 * Montserrat (subconjunto latino, alcanza para el español) servida desde el propio sitio. next/font la precarga
 * y genera una fuente de respaldo con las mismas medidas, así el texto no salta cuando termina de cargar.
 */
const montserrat = localFont({
  src: [
    { path: "../../node_modules/@fontsource/montserrat/files/montserrat-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../../node_modules/@fontsource/montserrat/files/montserrat-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-montserrat",
  display: "swap",
});

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Todas las páginas se generan en cada pedido: la Content Security Policy usa un nonce distinto cada vez
  // (src/proxy.ts) y Next solo puede agregarlo a sus scripts al generar la página.
  await connection();
  return (
    <html lang="es-AR" className={montserrat.variable}>
      <body>{children}</body>
    </html>
  );
}
