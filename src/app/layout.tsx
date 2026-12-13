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
 * Inter para el texto y Archivo para títulos y precios, en su subconjunto latino, que alcanza para el español. Se
 * sirven desde el propio sitio: next/font las precarga y genera fuentes de respaldo con las mismas medidas, así el
 * texto no salta cuando terminan de cargar.
 *
 * El sitio usa Archivo en un solo peso y ancho (800, 112 %). fonts/archivo-display.woff2 es esa única variante,
 * recortada de la fuente variable de @fontsource-variable/archivo 5.3.1 (archivo-latin-wdth-normal.woff2) con
 * fontTools: `instantiateVariableFont(font, {"wght": 800, "wdth": 112})`. Pesa 15 KB en vez de 90 KB.
 * Licencia: SIL Open Font License 1.1 (fonts/archivo-OFL.txt).
 */
const inter = localFont({
  src: [{ path: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2", weight: "100 900", style: "normal" }],
  variable: "--font-inter",
  display: "swap",
});
const archivo = localFont({
  src: [{ path: "./fonts/archivo-display.woff2", weight: "800", style: "normal" }],
  variable: "--font-archivo",
  display: "swap",
  declarations: [{ prop: "font-stretch", value: "112%" }],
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
