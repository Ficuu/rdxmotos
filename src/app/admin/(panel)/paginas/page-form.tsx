import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { CheckboxField, TextAreaField, TextField } from "@/components/ui/field";
import { savePageAction } from "./actions";

interface PageValues {
  id: string;
  slug: string;
  title: string;
  content: string;
  published: boolean;
}

export function PageForm({ page }: { page?: PageValues }) {
  return (
    <ActionForm action={savePageAction.bind(null, page?.id ?? null)}>
      <TextField label="Título" name="title" defaultValue={page?.title} required maxLength={120} />
      <TextField label="Slug (URL)" name="slug" defaultValue={page?.slug} hint="La página queda en /paginas/<slug>. Se arma solo con el título si lo dejás vacío." />
      <TextAreaField
        label="Contenido"
        name="content"
        defaultValue={page?.content ?? ""}
        rows={20}
        hint="Markdown: ## Título, **negrita**, - listas, [texto](https://link)."
      />
      <CheckboxField name="published" label="Publicada" defaultChecked={page?.published ?? true} />
      <SubmitButton>{page ? "Guardar" : "Crear página"}</SubmitButton>
    </ActionForm>
  );
}
