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
 * Inter para el texto y Archivo (con eje de ancho) para títulos y precios, en su subconjunto latino, que alcanza
 * para el español. Se sirven desde el propio sitio: next/font las precarga y genera fuentes de respaldo con las
 * mismas medidas, así el texto no salta cuando terminan de cargar.
 */
const inter = localFont({
  src: [{ path: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2", weight: "100 900", style: "normal" }],
  variable: "--font-inter",
  display: "swap",
});
const archivo = localFont({
  src: [{ path: "../../node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2", weight: "100 900", style: "normal" }],
  variable: "--font-archivo",
  display: "swap",
  declarations: [{ prop: "font-stretch", value: "62% 125%" }],
});

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Todas las páginas se generan en cada pedido: la Content Security Policy usa un nonce distinto cada vez
  // (src/proxy.ts) y Next solo puede agregarlo a sus scripts al generar la página.
  await connection();
  return (
    <html lang="es-AR" className={`${inter.variable} ${archivo.variable}`}>
      <body>{children}</body>
    </html>
  );
}
