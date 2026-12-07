"use client";

import Link from "next/link";

/**
 * Error inesperado en cualquier página (tienda o panel). No muestra el detalle: solo un código para
 * buscarlo en los logs del servidor.
 */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="container" style={{ padding: "64px 16px", textAlign: "center" }}>
      <h1>Algo salió mal</h1>
      <p>No pudimos mostrar esta página. Probá de nuevo en unos minutos.</p>
      <p style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
        <button type="button" className="btn btn-primary" onClick={reset}>
          Reintentar
        </button>
        <Link href="/" className="btn btn-secondary">
          Volver al inicio
        </Link>
      </p>
      {error.digest && <p className="muted">Código del error: {error.digest}</p>}
    </main>
  );
}
