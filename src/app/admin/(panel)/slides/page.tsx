import type { Metadata } from "next";
import { ActionForm, FieldError, SubmitButton } from "@/components/ui/action-form";
import { CheckboxField, TextField } from "@/components/ui/field";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";
import { ConfirmButton } from "../_components/confirm-button";
import { Empty, PageHeader } from "../_components/ui";
import { deleteSlideAction, saveSlideAction } from "./actions";

export const metadata: Metadata = { title: "Carrusel" };

function ImageInput({ name, label, hint, required, id = name }: { name: string; label: string; hint: string; required?: boolean; id?: string }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} name={name} type="file" accept="image/jpeg,image/png,image/webp" className="input" required={required} />
      <span className="field-hint">{hint}</span>
      <FieldError name={name} />
    </div>
  );
}

export default async function SlidesPage() {
  await requireAdmin();
  const slides = await db().heroSlide.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  return (
    <>
      <PageHeader title="Carrusel de la portada" />
      <div className="admin-grid">
        <div className="stack">
          {slides.length === 0 && <Empty>No hay imágenes en el carrusel.</Empty>}
          {slides.map((s) => (
            <section key={s.id} className="card">
              <div className="slide-preview">
                <img src={s.imageUrl} alt={s.alt} width={640} height={240} />
                {s.mobileImageUrl && <img src={s.mobileImageUrl} alt="" width={120} height={160} className="slide-mobile" />}
              </div>
              <ActionForm action={saveSlideAction.bind(null, s.id)}>
                <TextField id={`alt-${s.id}`} label="Descripción de la imagen" name="alt" defaultValue={s.alt} required />
                <TextField id={`link-${s.id}`} label="Link (opcional)" name="linkUrl" defaultValue={s.linkUrl ?? ""} placeholder="/productos/cascos" />
                <TextField id={`order-${s.id}`} label="Orden" name="sortOrder" type="number" defaultValue={String(s.sortOrder)} />
                <ImageInput id={`image-${s.id}`} name="image" label="Reemplazar imagen" hint="Escritorio: 1920 × 720 px aprox." />
                <ImageInput id={`mobile-${s.id}`} name="mobileImage" label={s.mobileImageUrl ? "Reemplazar imagen para celular" : "Imagen para celular (opcional)"} hint="Vertical, 800 × 1000 px aprox." />
                {s.mobileImageUrl && <CheckboxField name="removeMobileImage" label="Quitar imagen para celular" />}
                <CheckboxField name="active" label="Visible" defaultChecked={s.active} />
                <div className="actions">
                  <SubmitButton className="btn btn-secondary">Guardar</SubmitButton>
                  <ConfirmButton action={deleteSlideAction.bind(null, s.id)} confirm="¿Eliminar esta imagen del carrusel?">
                    Eliminar
                  </ConfirmButton>
                </div>
              </ActionForm>
            </section>
          ))}
        </div>
        <section className="card">
          <h2>Agregar imagen</h2>
          <ActionForm action={saveSlideAction.bind(null, null)}>
            <ImageInput name="image" label="Imagen" hint="JPG, PNG o WEBP de hasta 5 MB. Escritorio: 1920 × 720 px aprox." required />
            <ImageInput name="mobileImage" label="Imagen para celular (opcional)" hint="Vertical, 800 × 1000 px aprox." />
            <TextField label="Descripción de la imagen" name="alt" required hint="Para lectores de pantalla y buscadores. Ej.: Cascos LS2 con 20% OFF" />
            <TextField label="Link (opcional)" name="linkUrl" placeholder="/productos/cascos" />
            <TextField label="Orden" name="sortOrder" type="number" defaultValue={String(slides.length + 1)} />
            <CheckboxField name="active" label="Visible" defaultChecked />
            <SubmitButton>Agregar</SubmitButton>
          </ActionForm>
        </section>
      </div>
    </>
  );
}
