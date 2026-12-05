import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { CheckboxField, TextField } from "@/components/ui/field";
import { toDateTimeLocal } from "@/lib/dates";
import { savePromotionAction } from "./actions";
import { PromotionFields } from "./promotion-fields";

interface PromotionValues {
  id: string;
  name: string;
  type: "BUY_X_PAY_Y" | "PERCENTAGE" | "FREE_SHIPPING_OVER";
  config: unknown;
  startsAt: Date | null;
  endsAt: Date | null;
  active: boolean;
}

function readConfig(config: unknown) {
  const c = (config && typeof config === "object" ? config : {}) as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" ? v : undefined);
  return {
    buy: num(c.buy),
    pay: num(c.pay),
    percent: num(c.percent),
    minSubtotal: num(c.minSubtotal),
    scope: c.scope === "ALL" ? ("ALL" as const) : ("TAGGED" as const),
  };
}

export function PromotionForm({ promotion }: { promotion?: PromotionValues }) {
  const config = readConfig(promotion?.config);
  return (
    <ActionForm action={savePromotionAction.bind(null, promotion?.id ?? null)}>
      <TextField label="Nombre" name="name" defaultValue={promotion?.name} required maxLength={80} hint="Se muestra en el detalle del carrito. Ej.: 2x1 en cascos" />
      <PromotionFields type={promotion?.type} {...config} />
      <div className="form-row">
        <TextField label="Desde (opcional)" name="startsAt" type="datetime-local" defaultValue={toDateTimeLocal(promotion?.startsAt)} />
        <TextField label="Hasta (opcional)" name="endsAt" type="datetime-local" defaultValue={toDateTimeLocal(promotion?.endsAt)} />
      </div>
      <p className="field-hint">Hora de Argentina. Sin fechas, rige mientras esté activa.</p>
      <CheckboxField name="active" label="Activa" defaultChecked={promotion?.active ?? true} />
      <SubmitButton>{promotion ? "Guardar" : "Crear promoción"}</SubmitButton>
    </ActionForm>
  );
}
