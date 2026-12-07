import type { Metadata } from "next";
import { ActionForm, FieldError, SubmitButton } from "@/components/ui/action-form";
import { CheckboxField, SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { correoSenderSchema } from "@/lib/admin/schemas";
import { benefitsSchema } from "@/lib/store/settings";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";
import { PROVINCES } from "@/lib/provinces";
import { PageHeader } from "../_components/ui";
import { saveSettingsAction } from "./actions";

export const metadata: Metadata = { title: "Configuración" };

export default async function SettingsPage() {
  await requireAdmin();
  const s = await db().storeSettings.findUnique({ where: { id: 1 } });
  const senderParsed = correoSenderSchema.safeParse(s?.correoSender ?? {});
  const sender = senderParsed.success ? senderParsed.data : {};
  const benefitsParsed = benefitsSchema.safeParse(s?.benefits ?? []);
  const benefits = benefitsParsed.success ? benefitsParsed.data : [];
  const v = (x: { toString(): string } | null | undefined) => (x === null || x === undefined ? "" : x.toString());

  return (
    <>
      <PageHeader title="Configuración" />
      <ActionForm action={saveSettingsAction} className="stack settings-form">
        <section className="card">
          <h2>Tienda</h2>
          <TextField label="Nombre de la tienda" name="storeName" defaultValue={s?.storeName || "RDX Motos"} required />
          <TextField label="Texto de la barra superior" name="promoBarText" defaultValue={v(s?.promoBarText)} hint='Ej.: "Envío gratis en compras desde $150.000 · 10% OFF pagando por transferencia". No anuncies medios de pago que la tienda no acepta, como tarjetas o cuotas. Vacío: no se muestra.' />
          <div className="form-row">
            <TextField label="Teléfono" name="phone" defaultValue={v(s?.phone)} />
            <TextField label="WhatsApp" name="whatsapp" inputMode="numeric" defaultValue={v(s?.whatsapp)} hint="Con código de país y área, sin + ni espacios. Ej.: 5493511234567" />
          </div>
          <div className="form-row">
            <TextField label="Email de contacto" name="email" type="email" defaultValue={v(s?.email)} />
            <TextField label="Ciudad" name="city" defaultValue={v(s?.city)} hint="Se muestra en el pie. Ej.: Córdoba, Argentina" />
          </div>
          <div className="form-row">
            <TextField label="Instagram" name="instagram" defaultValue={v(s?.instagram)} placeholder="https://instagram.com/..." />
            <TextField label="Facebook" name="facebook" defaultValue={v(s?.facebook)} placeholder="https://facebook.com/..." />
          </div>
        </section>

        <section className="card">
          <h2>Beneficios de la home</h2>
          <p className="field-hint">Hasta 4 bloques debajo del carrusel. Si los dejás vacíos, se muestran los textos por defecto (envíos, transferencia y compra segura).</p>
          {[0, 1, 2, 3].map((i) => (
            <div className="form-row" key={i}>
              <TextField label={`Título ${i + 1}`} name={`benefits.${i}.title`} id={`benefit-title-${i}`} defaultValue={benefits[i]?.title ?? ""} maxLength={60} />
              <TextField label={`Texto ${i + 1}`} name={`benefits.${i}.text`} id={`benefit-text-${i}`} defaultValue={benefits[i]?.text ?? ""} maxLength={140} />
            </div>
          ))}
        </section>

        <section className="card">
          <h2>Transferencia bancaria</h2>
          <p className="field-hint">Estos datos se muestran al comprador al terminar el pedido.</p>
          <div className="form-row">
            <TextField label="Banco" name="bankName" defaultValue={v(s?.bankName)} />
            <TextField label="Titular" name="bankHolder" defaultValue={v(s?.bankHolder)} />
          </div>
          <div className="form-row">
            <TextField label="CBU / CVU" name="bankCbu" inputMode="numeric" defaultValue={v(s?.bankCbu)} />
            <TextField label="Alias" name="bankAlias" defaultValue={v(s?.bankAlias)} />
            <TextField label="CUIT / CUIL del titular" name="bankHolderTaxId" inputMode="numeric" defaultValue={v(s?.bankHolderTaxId)} />
          </div>
          <CheckboxField name="transferDiscountEnabled" label="Descuento por pagar con transferencia" defaultChecked={s?.transferDiscountEnabled} />
          <FieldError name="transferDiscountEnabled" />
          <TextField label="Porcentaje" name="transferDiscountPercent" inputMode="decimal" defaultValue={v(s?.transferDiscountPercent ?? 0)} hint="Se calcula sobre el subtotal después de las promociones." />
        </section>

        <section className="card">
          <h2>Retiro en el local y efectivo</h2>
          <CheckboxField name="pickupEnabled" label="Ofrecer retiro en el local" defaultChecked={s?.pickupEnabled} />
          <TextField label="Dirección" name="pickupAddress" defaultValue={v(s?.pickupAddress)} />
          <TextField label="Horarios" name="pickupHours" defaultValue={v(s?.pickupHours)} placeholder="Lunes a viernes de 9 a 18 · Sábados de 9 a 13" />
          <TextAreaField label="Indicaciones para retirar" name="pickupInstructions" defaultValue={v(s?.pickupInstructions)} rows={3} />
          <hr />
          <CheckboxField name="cashEnabled" label="Aceptar efectivo (solo con retiro en el local)" defaultChecked={s?.cashEnabled} />
          <FieldError name="cashEnabled" />
          <CheckboxField name="cashDiscountEnabled" label="Descuento por pagar en efectivo" defaultChecked={s?.cashDiscountEnabled} />
          <FieldError name="cashDiscountEnabled" />
          <TextField label="Porcentaje" name="cashDiscountPercent" inputMode="decimal" defaultValue={v(s?.cashDiscountPercent ?? 0)} />
        </section>

        <section className="card">
          <h2>Envíos y pedidos</h2>
          <div className="form-row">
            <TextField label="Costo de envío" name="shippingCost" inputMode="decimal" defaultValue={v(s?.shippingCost ?? 0)} required hint="Mismo costo a domicilio o sucursal." />
            <TextField label="Envío gratis desde (opcional)" name="freeShippingThreshold" inputMode="decimal" defaultValue={v(s?.freeShippingThreshold)} hint="Subtotal después de promociones." />
          </div>
          <TextField
            label="Cancelar pedidos impagos después de (horas)"
            name="unpaidOrderExpiryHours"
            type="number"
            min={1}
            defaultValue={v(s?.unpaidOrderExpiryHours)}
            hint="Vacío: no se cancelan solos. Se aplica a los pedidos nuevos."
          />
        </section>

        <section className="card">
          <h2>Remitente para Correo Argentino</h2>
          <p className="field-hint">Datos de quien despacha. Se usan al dar de alta los envíos.</p>
          <div className="form-row">
            <TextField id="sender-name" label="Nombre o razón social" name="sender.name" defaultValue={sender.name ?? ""} />
            <TextField id="sender-phone" label="Teléfono" name="sender.phone" inputMode="numeric" defaultValue={sender.phone ?? ""} />
            <TextField id="sender-email" label="Email" name="sender.email" type="email" defaultValue={sender.email ?? ""} />
          </div>
          <div className="form-row">
            <TextField id="sender-street" label="Calle" name="sender.street" defaultValue={sender.street ?? ""} />
            <TextField id="sender-number" label="Número" name="sender.streetNumber" defaultValue={sender.streetNumber ?? ""} />
            <TextField id="sender-floor" label="Piso" name="sender.floor" defaultValue={sender.floor ?? ""} />
            <TextField id="sender-apartment" label="Depto." name="sender.apartment" defaultValue={sender.apartment ?? ""} />
          </div>
          <div className="form-row">
            <TextField id="sender-city" label="Localidad" name="sender.city" defaultValue={sender.city ?? ""} />
            <SelectField
              id="sender-province"
              label="Provincia"
              name="sender.provinceCode"
              defaultValue={sender.provinceCode ?? ""}
              options={[{ value: "", label: "Elegí…" }, ...Object.entries(PROVINCES).map(([value, label]) => ({ value, label }))]}
            />
            <TextField id="sender-postal" label="Código postal" name="sender.postalCode" defaultValue={sender.postalCode ?? ""} />
          </div>
        </section>

        <div className="actions sticky-actions">
          <SubmitButton>Guardar configuración</SubmitButton>
        </div>
      </ActionForm>
    </>
  );
}
