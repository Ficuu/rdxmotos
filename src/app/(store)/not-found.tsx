import Link from "next/link";

export default function StoreNotFound() {
  return (
    <div className="container narrow-page not-found">
      <h1>No encontramos esta página</h1>
      <p>Puede que el producto ya no esté disponible o que el link esté mal escrito.</p>
      <p>
        <Link href="/productos" className="btn btn-primary">
          Ver productos
        </Link>
      </p>
    </div>
  );
}
