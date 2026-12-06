"use client";

import { useState } from "react";
import { FieldError } from "@/components/ui/action-form";
import { SelectField, TextField } from "@/components/ui/field";
import { PromoText, TagBadge } from "@/components/ui/tag-badge";
import { contrastRatio, MIN_TEXT_CONTRAST } from "@/lib/color";

interface Props {
  label?: string;
  type?: "BADGE" | "PROMO";
  bgColor?: string;
  textColor?: string;
}

/** Texto, tipo y colores del tag con una vista previa en vivo. */
export function TagFields({ label = "", type = "BADGE", bgColor = "#cc0000", textColor = "#ffffff" }: Props) {
  const [values, setValues] = useState({ label, type, bgColor, textColor });
  const set = (key: keyof typeof values) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value }));
  const preview = { label: values.label || "Texto", bgColor: values.bgColor, textColor: values.textColor };
  // Círculo: texto sobre el fondo. Texto destacado: color sobre el fondo blanco de la página.
  const ratio = values.type === "BADGE" ? contrastRatio(values.bgColor, values.textColor) : contrastRatio(values.bgColor, "#ffffff");

  return (
    <>
      <TextField label="Texto" name="label" defaultValue={label} required maxLength={40} onChange={set("label")} hint='Ej.: "2X1", "ENVÍO GRATIS", "¡LLEVÁ 2 Y PAGÁ 1!"' />
      <SelectField
        label="Tipo"
        name="type"
        defaultValue={type}
        onChange={set("type")}
        options={[
          { value: "BADGE", label: "Círculo sobre la imagen" },
          { value: "PROMO", label: "Texto destacado debajo del precio" },
        ]}
      />
      <div className="form-row">
        <div className="field">
          <label htmlFor="bgColor">{values.type === "BADGE" ? "Color de fondo" : "Color del texto"}</label>
          <input id="bgColor" name="bgColor" type="color" className="input input-color" defaultValue={bgColor} onChange={set("bgColor")} />
          <FieldError name="bgColor" />
        </div>
        <div className="field" hidden={values.type !== "BADGE"}>
          <label htmlFor="textColor">Color del texto</label>
          <input id="textColor" name="textColor" type="color" className="input input-color" defaultValue={textColor} onChange={set("textColor")} />
          <FieldError name="textColor" />
        </div>
      </div>
      <div className="tag-preview" aria-label="Vista previa">
        {values.type === "BADGE" ? <TagBadge tag={preview} /> : <PromoText tag={preview} />}
      </div>
      {ratio < MIN_TEXT_CONTRAST && (
        <p className="alert alert-warning" role="status">
          Contraste bajo ({ratio.toFixed(1).replace(".", ",")}:1): puede costar leerlo. Probá un color más oscuro; lo recomendado es al menos 4,5:1.
        </p>
      )}
    </>
  );
}
