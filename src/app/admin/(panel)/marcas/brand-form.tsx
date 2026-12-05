import { ActionForm, FieldError, SubmitButton } from "@/components/ui/action-form";
import { CheckboxField, TextField } from "@/components/ui/field";
import { saveBrandAction } from "./actions";

interface BrandValues {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  active: boolean;
}

export function BrandForm({ brand }: { brand?: BrandValues }) {
  return (
    <ActionForm action={saveBrandAction.bind(null, brand?.id ?? null)}>
      <TextField label="Nombre" name="name" defaultValue={brand?.name} required maxLength={80} />
      <TextField label="Slug (URL)" name="slug" defaultValue={brand?.slug} hint="Se arma solo con el nombre si lo dejás vacío." />
      {brand?.logoUrl && (
        <div className="field">
          <img src={brand.logoUrl} alt={`Logo de ${brand.name}`} className="brand-logo" width={160} height={80} />
          <CheckboxField name="removeLogo" label="Quitar logo" />
        </div>
      )}
      <div className="field">
        <label htmlFor="logo">{brand?.logoUrl ? "Reemplazar logo" : "Logo (opcional)"}</label>
        <input id="logo" name="logo" type="file" accept="image/jpeg,image/png,image/webp" className="input" />
        <span className="field-hint">JPG, PNG o WEBP de hasta 5 MB.</span>
        <FieldError name="logo" />
      </div>
      <CheckboxField name="active" label="Activa" defaultChecked={brand?.active ?? true} />
      <SubmitButton>{brand ? "Guardar" : "Crear marca"}</SubmitButton>
    </ActionForm>
  );
}
