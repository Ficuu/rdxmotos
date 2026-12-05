import Link from "next/link";

export default function NotFound() {
  return (
    <main className="container" style={{ padding: "64px 16px", textAlign: "center" }}>
      <h1>Página no encontrada</h1>
      <p>
        <Link href="/">Volver al inicio</Link>
      </p>
    </main>
  );
}
