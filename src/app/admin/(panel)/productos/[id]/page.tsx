import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm, FieldError, SubmitButton } from "@/components/ui/action-form";
import { TextField } from "@/components/ui/field";
import { isId } from "@/lib/admin/parse";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";
import { ConfirmButton } from "../../_components/confirm-button";
import { PageHeader } from "../../_components/ui";
import {
  deleteImageAction,
  deleteProductAction,
  deleteVariantAction,
  generateVariantsAction,
  updateImagesAction,
  updateProductAction,
  updateVariantsAction,
  uploadImagesAction,
} from "../actions";
import { ProductForm } from "../product-form";

type Params = { params: Promise<{ id: string }>; searchParams: Promise<{ creado?: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  await requireAdmin();
  const { id } = await params;
  if (!isId(id)) return {};
  const product = await db().product.findUnique({ where: { id }, select: { name: true } });
  return { title: product?.name ?? "Producto" };
}

export default async function EditProductPage({ params, searchParams }: Params) {
  await requireAdmin();
  const { id } = await params;
  if (!isId(id)) notFound();
  const { creado } = await searchParams;
  const product = await db().product.findUnique({
    where: { id },
    include: {
      categories: { select: { id: true } },
      tags: { select: { id: true } },
      images: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] },
      variants: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
      _count: { select: { orderItems: true } },
    },
  });
  if (!product) notFound();
  const colors = [...new Set(product.variants.map((v) => v.color).filter((c): c is string => Boolean(c)))];
  const totalStock = product.variants.filter((v) => v.active).reduce((sum, v) => sum + v.stock, 0);

  return (
    <>
      <PageHeader
        title={product.name}
        crumbs={[{ href: "/admin/productos", label: "Productos" }]}
        actions={
          <ConfirmButton
            action={deleteProductAction.bind(null, product.id)}
            confirm={
              product._count.orderItems > 0
                ? `"${product.name}" figura en ${product._count.orderItems} líneas de pedidos. Los pedidos conservan sus datos. ¿Eliminarlo igual? Si solo querés ocultarlo, desmarcá "Visible en la tienda".`
                : `¿Eliminar "${product.name}"? Se borran también sus imágenes y variantes.`
            }
          >
            Eliminar producto
          </ConfirmButton>
        }
      />
      {creado && (
        <div className="alert alert-success" role="status">
          Producto creado. Ahora cargá imágenes y variantes.
        </div>
      )}

      <div className="admin-grid admin-grid-wide">
        <ProductForm action={updateProductAction.bind(null, product.id)} product={product} submitLabel="Guardar producto" />

        <div className="stack">
          <section className="card" id="imagenes">
            <h2>Imágenes</h2>
            {product.images.length > 0 && (
              <ActionForm action={updateImagesAction.bind(null, product.id)}>
                <div className="image-grid">
                  {product.images.map((img) => (
                    <figure key={img.id}>
                      <img src={img.url} alt={img.alt} width={160} height={160} />
                      <label className="small">
                        Texto alternativo
                        <input className="input" name={`alt.${img.id}`} defaultValue={img.alt} maxLength={200} />
                      </label>
                      <FieldError name={`alt.${img.id}`} />
                      <label className="small">
                        Color
                        <input className="input" name={`color.${img.id}`} defaultValue={img.color ?? ""} list="product-colors" placeholder="Todos" />
                      </label>
                      <label className="small">
                        Orden
                        <input className="input" name={`sortOrder.${img.id}`} type="number" defaultValue={img.sortOrder} />
                      </label>
                      <FieldError name={`sortOrder.${img.id}`} />
                      <ConfirmButton action={deleteImageAction.bind(null, product.id, img.id)} confirm="¿Eliminar esta imagen?">
                        Eliminar
                      </ConfirmButton>
                    </figure>
                  ))}
                </div>
                <datalist id="product-colors">
                  {colors.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
                <p className="field-hint">La primera imagen es la principal. Si indicás un color, la imagen se muestra al elegir ese color.</p>
                <SubmitButton className="btn btn-secondary">Guardar imágenes</SubmitButton>
              </ActionForm>
            )}
            <ActionForm action={uploadImagesAction.bind(null, product.id)}>
              <div className="field">
                <label htmlFor="images">Subir imágenes</label>
                <input id="images" name="images" type="file" accept="image/jpeg,image/png,image/webp" multiple className="input" />
                <span className="field-hint">JPG, PNG o WEBP de hasta 5 MB. Hasta 5 por vez. Cuadradas de 1000 × 1000 px se ven mejor.</span>
                <FieldError name="images" />
              </div>
              <SubmitButton className="btn btn-secondary">Subir</SubmitButton>
            </ActionForm>
          </section>

        </div>
      </div>
      <section className="card" id="variantes">
        <h2>Variantes y stock</h2>
        <p className="muted small">
          Stock total disponible: <strong>{totalStock}</strong>. El stock se descuenta al confirmar el pago de un pedido.
        </p>
        {product.variants.length > 0 && (
          <ActionForm action={updateVariantsAction.bind(null, product.id)}>
            <div className="table-wrap">
              <table className="table variant-table">
                <thead>
                  <tr>
                    <th>Color</th>
                    <th>Talle</th>
                    <th>SKU</th>
                    <th>Stock</th>
                    <th>Precio propio</th>
                    <th>Orden</th>
                    <th>Activa</th>
                    <th aria-label="Eliminar" />
                  </tr>
                </thead>
                <tbody>
                  {product.variants.map((v) => (
                    <tr key={v.id}>
                      <td>{v.color ?? <span className="muted">—</span>}</td>
                      <td>{v.size ?? <span className="muted">—</span>}</td>
                      <td>
                        <input className="input" name={`sku.${v.id}`} defaultValue={v.sku ?? ""} aria-label="SKU" maxLength={60} />
                        <FieldError name={`sku.${v.id}`} />
                      </td>
                      <td>
                        <input className="input" name={`stock.${v.id}`} type="number" min={0} defaultValue={v.stock} aria-label="Stock" required />
                        <FieldError name={`stock.${v.id}`} />
                      </td>
                      <td>
                        <input
                          className="input"
                          name={`price.${v.id}`}
                          inputMode="decimal"
                          defaultValue={v.price?.toString() ?? ""}
                          aria-label="Precio propio"
                          placeholder="Igual al producto"
                        />
                        <FieldError name={`price.${v.id}`} />
                      </td>
                      <td>
                        <input className="input" name={`sortOrder.${v.id}`} type="number" defaultValue={v.sortOrder} aria-label="Orden" />
                      </td>
                      <td>
                        <input type="checkbox" name={`active.${v.id}`} defaultChecked={v.active} aria-label="Activa" />
                      </td>
                      <td>
                        <ConfirmButton
                          action={deleteVariantAction.bind(null, product.id, v.id)}
                          confirm={`¿Eliminar la variante ${[v.color, v.size].filter(Boolean).join(" / ") || "única"}?`}
                        >
                          Quitar
                        </ConfirmButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <SubmitButton className="btn btn-secondary">Guardar variantes</SubmitButton>
          </ActionForm>
        )}
        <details className="subsection" open={product.variants.length <= 1}>
          <summary>Agregar colores y talles</summary>
          <ActionForm action={generateVariantsAction.bind(null, product.id)}>
            <p className="field-hint">Se crean todas las combinaciones que todavía no existan. Separá los valores con comas.</p>
            <TextField label="Colores" name="colors" placeholder="Negro mate, Blanco, Rojo" />
            <TextField label="Talles" name="sizes" placeholder="S, M, L, XL" />
            <TextField label="Stock inicial de cada una" name="stock" type="number" min={0} defaultValue="0" />
            <SubmitButton className="btn btn-secondary">Crear variantes</SubmitButton>
          </ActionForm>
        </details>
      </section>
    </>
  );
}
