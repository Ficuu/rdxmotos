import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { CheckboxField, SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { db } from "@/lib/db";
import { saveCategoryAction } from "./actions";

interface CategoryValues {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  parentId: string | null;
  sortOrder: number;
  active: boolean;
}

export async function CategoryForm({ category }: { category?: CategoryValues }) {
  const parents = await db().category.findMany({
    where: { parentId: null, ...(category && { id: { not: category.id } }) },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true },
  });
  return (
    <ActionForm action={saveCategoryAction.bind(null, category?.id ?? null)}>
      <TextField label="Nombre" name="name" defaultValue={category?.name} required maxLength={80} />
      <TextField label="Slug (URL)" name="slug" defaultValue={category?.slug} hint="Se arma solo con el nombre si lo dejás vacío." />
      <SelectField
        label="Dentro de"
        name="parentId"
        defaultValue={category?.parentId ?? ""}
        options={[{ value: "", label: "Ninguna (categoría principal)" }, ...parents.map((p) => ({ value: p.id, label: p.name }))]}
      />
      <TextAreaField label="Descripción" name="description" defaultValue={category?.description ?? ""} rows={3} />
      <TextField label="Orden" name="sortOrder" type="number" defaultValue={String(category?.sortOrder ?? 0)} />
      <CheckboxField name="active" label="Visible en la tienda" defaultChecked={category?.active ?? true} />
      <SubmitButton>{category ? "Guardar" : "Crear categoría"}</SubmitButton>
    </ActionForm>
  );
}
