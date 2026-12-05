import { ActionForm, FieldError, SubmitButton } from "@/components/ui/action-form";
import { CheckboxField, SelectField, TextAreaField, TextField } from "@/components/ui/field";
import type { ActionState } from "@/lib/action-state";
import { db } from "@/lib/db";

type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;

export interface ProductFormValues {
  name: string;
  slug: string;
  description: string | null;
  brandId: string | null;
  price: { toString(): string };
  compareAtPrice: { toString(): string } | null;
  active: boolean;
  featured: boolean;
  sortOrder: number;
  weightGrams: number | null;
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  categories: { id: string }[];
  tags: { id: string }[];
}

export async function ProductForm({ action, product, submitLabel }: { action: Action; product?: ProductFormValues; submitLabel: string }) {
  const [brands, categories, tags] = await Promise.all([
    db().brand.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db().category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, parentId: true } }),
    db().tag.findMany({ orderBy: [{ sortOrder: "asc" }, { label: "asc" }], select: { id: true, label: true, bgColor: true, textColor: true, active: true } }),
  ]);
  const categoryIds = new Set(product?.categories.map((c) => c.id));
  const tagIds = new Set(product?.tags.map((t) => t.id));
  const parentName = new Map(categories.map((c) => [c.id, c.name]));
  const str = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));

  return (
    <ActionForm action={action} className="stack">
      <section className="card">
        <h2>Datos</h2>
        <TextField label="Nombre" name="name" defaultValue={product?.name} required maxLength={120} />
        <TextField
          label="Slug (URL)"
          name="slug"
          defaultValue={product?.slug}
          hint="Se arma solo con el nombre si lo dejás vacío. Ej.: casco-ls2-rapid"
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
        />
        <TextAreaField label="Descripción" name="description" defaultValue={product?.description ?? ""} rows={8} hint="Admite Markdown: **negrita**, listas con -, títulos con ##." />
        <SelectField
          label="Marca"
          name="brandId"
          defaultValue={product?.brandId ?? ""}
          options={[{ value: "", label: "Sin marca" }, ...brands.map((b) => ({ value: b.id, label: b.name }))]}
        />
      </section>

      <section className="card">
        <h2>Precio</h2>
        <div className="form-row">
          <TextField label="Precio de lista" name="price" inputMode="decimal" defaultValue={product?.price.toString()} required hint="Por unidad. Ej.: 89990" />
          <TextField
            label="Precio anterior (opcional)"
            name="compareAtPrice"
            inputMode="decimal"
            defaultValue={product?.compareAtPrice?.toString() ?? ""}
            hint="Se muestra tachado con el % OFF."
          />
        </div>
      </section>

      <section className="card">
        <h2>Organización</h2>
        <fieldset className="fieldset">
          <legend>Categorías</legend>
          {categories.length === 0 && <p className="muted small">No hay categorías. Creá alguna en Categorías.</p>}
          <div className="check-grid">
            {categories.map((c) => (
              <CheckboxField
                key={c.id}
                name="categoryIds"
                value={c.id}
                label={c.parentId ? `${parentName.get(c.parentId)} › ${c.name}` : c.name}
                defaultChecked={categoryIds.has(c.id)}
              />
            ))}
          </div>
          <FieldError name="categoryIds" />
        </fieldset>
        <fieldset className="fieldset">
          <legend>Tags</legend>
          {tags.length === 0 && <p className="muted small">No hay tags. Creá alguno en Tags.</p>}
          <div className="check-grid">
            {tags.map((t) => (
              <label key={t.id} className="checkbox">
                <input type="checkbox" name="tagIds" value={t.id} defaultChecked={tagIds.has(t.id)} />
                <span className="tag-chip" style={{ background: t.bgColor, color: t.textColor }}>
                  {t.label}
                </span>
                {!t.active && <span className="muted small">(inactivo)</span>}
              </label>
            ))}
          </div>
          <FieldError name="tagIds" />
        </fieldset>
        <div className="form-row">
          <TextField label="Orden" name="sortOrder" type="number" defaultValue={str(product?.sortOrder ?? 0)} hint="Menor número, más arriba." />
        </div>
        <CheckboxField name="active" label="Visible en la tienda" defaultChecked={product?.active ?? true} />
        <CheckboxField name="featured" label="Mostrar en Destacados" defaultChecked={product?.featured ?? false} />
      </section>

      <section className="card">
        <h2>Paquete para el envío</h2>
        <p className="field-hint">Por unidad, con la caja. Se usa para dar de alta el envío en Correo Argentino.</p>
        <div className="form-row">
          <TextField label="Peso (g)" name="weightGrams" type="number" min={1} defaultValue={str(product?.weightGrams)} />
          <TextField label="Largo (cm)" name="lengthCm" type="number" min={1} defaultValue={str(product?.lengthCm)} />
          <TextField label="Ancho (cm)" name="widthCm" type="number" min={1} defaultValue={str(product?.widthCm)} />
          <TextField label="Alto (cm)" name="heightCm" type="number" min={1} defaultValue={str(product?.heightCm)} />
        </div>
      </section>

      <div className="actions">
        <SubmitButton>{submitLabel}</SubmitButton>
      </div>
    </ActionForm>
  );
}
