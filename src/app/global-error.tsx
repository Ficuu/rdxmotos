"use client";

import "./globals.css";

/** Error en el layout raíz: reemplaza toda la página, así que trae su propio <html>. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="es-AR">
      <body>
        <main className="container" style={{ padding: "64px 16px", textAlign: "center" }}>
          <h1>Algo salió mal</h1>
          <p>No pudimos mostrar esta página. Probá de nuevo en unos minutos.</p>
          <p>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- recarga completa: la app no se pudo montar */}
            <a href="/" className="btn btn-primary">
              Volver al inicio
            </a>
          </p>
          {error.digest && <p className="muted">Código del error: {error.digest}</p>}
        </main>
      </body>
    </html>
  );
}
