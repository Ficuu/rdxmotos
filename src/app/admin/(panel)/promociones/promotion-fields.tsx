"use client";

import { useState } from "react";
import { SelectField, TextField } from "@/components/ui/field";

type PromotionType = "BUY_X_PAY_Y" | "PERCENTAGE" | "FREE_SHIPPING_OVER";

interface Props {
  type?: PromotionType;
  scope?: "TAGGED" | "ALL";
  buy?: number;
  pay?: number;
  percent?: number;
  minSubtotal?: number;
}

/** Tipo de promoción y los campos de configuración que corresponden a ese tipo. */
export function PromotionFields({ type = "BUY_X_PAY_Y", scope = "TAGGED", buy = 2, pay = 1, percent, minSubtotal }: Props) {
  const [current, setCurrent] = useState<PromotionType>(type);
  return (
    <>
      <SelectField
        label="Tipo"
        name="type"
        defaultValue={type}
        onChange={(e) => setCurrent(e.target.value as PromotionType)}
        options={[
          { value: "BUY_X_PAY_Y", label: "Llevá X y pagá Y (ej. 2x1)" },
          { value: "PERCENTAGE", label: "Porcentaje de descuento" },
          { value: "FREE_SHIPPING_OVER", label: "Envío gratis" },
        ]}
      />
      {current === "BUY_X_PAY_Y" && (
        <div className="form-row">
          <TextField label="Llevá" name="buy" type="number" min={2} max={20} defaultValue={String(buy)} required />
          <TextField label="Pagá" name="pay" type="number" min={1} max={19} defaultValue={String(pay)} required />
        </div>
      )}
      {current === "BUY_X_PAY_Y" && (
        <p className="field-hint">Cuenta unidades, aunque sean de productos, colores o talles distintos. Las unidades gratis son las de menor precio.</p>
      )}
      {current === "PERCENTAGE" && (
        <TextField label="Descuento (%)" name="percent" inputMode="decimal" defaultValue={percent === undefined ? "" : String(percent)} required />
      )}
      {current === "FREE_SHIPPING_OVER" && (
        <TextField
          label="Compra mínima"
          name="minSubtotal"
          inputMode="decimal"
          defaultValue={minSubtotal === undefined ? "0" : String(minSubtotal)}
          hint="Con 0, el envío es gratis siempre que el carrito tenga un producto alcanzado."
          required
        />
      )}
      <SelectField
        label="Alcance"
        name="scope"
        defaultValue={scope}
        options={[
          { value: "TAGGED", label: "Productos con un tag asociado a esta promoción" },
          { value: "ALL", label: "Todos los productos" },
        ]}
        hint="Para el alcance por tag, creá un tag en Tags y asocialo a esta promoción."
      />
    </>
  );
}
