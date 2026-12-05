import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { CheckboxField, SelectField, TextField } from "@/components/ui/field";
import { db } from "@/lib/db";
import { saveTagAction } from "./actions";
import { TagFields } from "./tag-fields";

interface TagValues {
  id: string;
  label: string;
  type: "BADGE" | "PROMO";
  bgColor: string;
  textColor: string;
  promotionId: string | null;
  sortOrder: number;
  active: boolean;
}

export async function TagForm({ tag }: { tag?: TagValues }) {
  const promotions = await db().promotion.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, active: true } });
  return (
    <ActionForm action={saveTagAction.bind(null, tag?.id ?? null)}>
      <TagFields label={tag?.label} type={tag?.type} bgColor={tag?.bgColor.toLowerCase()} textColor={tag?.textColor.toLowerCase()} />
      <SelectField
        label="Promoción asociada"
        name="promotionId"
        defaultValue={tag?.promotionId ?? ""}
        options={[
          { value: "", label: "Ninguna (solo informativo)" },
          ...promotions.map((p) => ({ value: p.id, label: p.active ? p.name : `${p.name} (inactiva)` })),
        ]}
        hint="Los productos con este tag entran en esa promoción."
      />
      <TextField label="Orden" name="sortOrder" type="number" defaultValue={String(tag?.sortOrder ?? 0)} />
      <CheckboxField name="active" label="Activo" defaultChecked={tag?.active ?? true} />
      <SubmitButton>{tag ? "Guardar" : "Crear tag"}</SubmitButton>
    </ActionForm>
  );
}
