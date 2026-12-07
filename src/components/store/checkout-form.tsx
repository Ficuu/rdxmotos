"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { placeOrderAction } from "@/app/(store)/actions";
import { FormStateProvider } from "@/components/ui/action-form";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import type { ActionState } from "@/lib/action-state";
import { clearCart, useCart } from "@/lib/cart/storage";
import { formatARS, type Cents } from "@/lib/money";
import { DELIVERY_LABELS, PAYMENT_LABELS } from "@/lib/orders/labels";
import type { PublicSettings } from "@/lib/store/settings";
import { CartSummary } from "./cart-summary";
import { PrivacyNote } from "./privacy-note";
import { useHydrated, useQuote } from "./use-quote";

type Delivery = "HOME" | "BRANCH" | "PICKUP";
type Payment = "TRANSFER" | "CASH";

interface Props {
  shippingCost: Cents;
  pickup: PublicSettings["pickup"];
  cashEnabled: boolean;
  transferDiscountPercent: number | null;
  cashDiscountPercent: number | null;
  provinces: { value: string; label: string }[];
  branchAvailable: boolean;
  privacyPublished: boolean;
}

const text = (fd: FormData, name: string) => String(fd.get(name) ?? "");

export function CheckoutForm({ shippingCost, pickup, cashEnabled, transferDiscountPercent, cashDiscountPercent, provinces, branchAvailable, privacyPublished }: Props) {
  const router = useRouter();
  const hydrated = useHydrated();
  const items = useCart();
  const [delivery, setDelivery] = useState<Delivery>("HOME");
  const [payment, setPayment] = useState<Payment>("TRANSFER");
  const [state, setState] = useState<ActionState>(null);
  const [pending, startTransition] = useTransition();
  const [placed, setPlaced] = useState(false);
  const { quote, quotedPaymentMethod, error: quoteError, loading, notices, refresh } = useQuote(placed ? [] : items, delivery, payment);

  // Efectivo solo con retiro en el local: elegirlo fija la entrega.
  const cashSelected = payment === "CASH";

  function choosePayment(p: Payment) {
    setPayment(p);
    if (p === "CASH") setDelivery("PICKUP");
  }

  // Al corregir un campo, su error deja de mostrarse.
  function clearFieldError(event: FormEvent<HTMLFormElement>) {
    const name = (event.target as HTMLInputElement).name;
    if (!name || !state?.fieldErrors?.[name]) return;
    const rest = { ...state.fieldErrors };
    delete rest[name];
    setState({ ...state, fieldErrors: rest });
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !quote) return;
    const fd = new FormData(event.currentTarget);
    const deliveryData =
      delivery === "HOME"
        ? {
            method: "HOME",
            street: text(fd, "delivery.street"),
            streetNumber: text(fd, "delivery.streetNumber"),
            floor: text(fd, "delivery.floor"),
            apartment: text(fd, "delivery.apartment"),
            city: text(fd, "delivery.city"),
            provinceCode: text(fd, "delivery.provinceCode"),
            postalCode: text(fd, "delivery.postalCode"),
          }
        : { method: delivery };
    const payload = {
      customer: { name: text(fd, "customer.name"), email: text(fd, "customer.email"), phone: text(fd, "customer.phone"), dni: text(fd, "customer.dni") },
      delivery: deliveryData,
      paymentMethod: payment,
      // Se envían las cantidades ya ajustadas al stock por la última cotización.
      items: quote.lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
      customerNotes: text(fd, "customerNotes"),
    };
    const form = event.currentTarget;
    startTransition(async () => {
      const res = await placeOrderAction(payload).catch(() => ({ ok: false as const, message: "No pudimos enviar el pedido. Revisá tu conexión y volvé a intentar." }));
      if (res.ok) {
        setPlaced(true);
        clearCart();
        router.push(`/pedido/${res.token}`);
        return;
      }
      setState({ ok: false, message: res.message, details: "details" in res ? res.details : undefined, fieldErrors: "fieldErrors" in res ? res.fieldErrors : undefined });
      if ("fieldErrors" in res && res.fieldErrors) {
        const first = Object.keys(res.fieldErrors)[0];
        const el = first ? form.querySelector<HTMLElement>(`[name="${CSS.escape(first)}"]`) : null;
        el?.focus();
      } else {
        refresh(); // puede haber cambiado el stock o un precio
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
  }

  if (placed) {
    return (
      <p className="muted" role="status">
        ¡Pedido creado! Te llevamos a los datos para pagar…
      </p>
    );
  }
  if (!hydrated || (items.length > 0 && !quote && !quoteError)) {
    return (
      <p className="muted" role="status">
        Cargando el carrito…
      </p>
    );
  }
  if (items.length === 0) {
    return (
      <div className="empty-state">
        <p>Tu carrito está vacío.</p>
        <Link href="/productos" className="btn btn-primary">
          Ver productos
        </Link>
      </div>
    );
  }

  return (
    <FormStateProvider pending={pending} state={state}>
      <form className="checkout-layout" onSubmit={onSubmit} onInput={clearFieldError} onChange={clearFieldError} noValidate>
        <div className="checkout-main">
          {state?.message && (
            <div className="alert alert-error" role="alert">
              {state.message}
              {state.details && state.details.length > 0 && (
                <ul>
                  {state.details.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {notices.length > 0 && (
            <div className="alert alert-warning" role="status">
              <ul>
                {notices.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </div>
          )}

          <section className="card checkout-step">
            <h2>1. Tus datos</h2>
            <TextField label="Nombre y apellido" name="customer.name" autoComplete="name" required maxLength={120} />
            <div className="form-row">
              <TextField label="Email" name="customer.email" type="email" autoComplete="email" required maxLength={200} hint="Junto con el número de pedido, te sirve para ver el seguimiento." />
              <TextField label="Teléfono" name="customer.phone" type="tel" autoComplete="tel" required maxLength={20} hint="Con código de área. Ej.: 351 1234567" />
            </div>
            <TextField label="DNI (opcional)" name="customer.dni" inputMode="numeric" maxLength={8} hint="Solo números. Ayuda a que el correo entregue el paquete." />
          </section>

          <section className="card checkout-step">
            <h2>2. Entrega</h2>
            <fieldset className="choice-group">
              <legend className="visually-hidden">Forma de entrega</legend>
              <Choice name="delivery.method" value="HOME" checked={delivery === "HOME"} onChange={() => setDelivery("HOME")} title={DELIVERY_LABELS.HOME} disabled={cashSelected}>
                Correo Argentino · {shippingCost > 0 ? formatARS(shippingCost) : "Gratis"}
                {quote?.freeShipping && delivery === "HOME" && shippingCost > 0 && " → ¡Gratis para este pedido!"}
              </Choice>
              {branchAvailable && (
                <Choice name="delivery.method" value="BRANCH" checked={delivery === "BRANCH"} onChange={() => setDelivery("BRANCH")} title={DELIVERY_LABELS.BRANCH} disabled={cashSelected}>
                  Retirás en una sucursal de Correo Argentino
                </Choice>
              )}
              {pickup && (
                <Choice name="delivery.method" value="PICKUP" checked={delivery === "PICKUP"} onChange={() => setDelivery("PICKUP")} title={DELIVERY_LABELS.PICKUP}>
                  Sin cargo · {pickup.address}
                </Choice>
              )}
            </fieldset>
            {cashSelected && <p className="field-hint">Pagando en efectivo, el pedido se retira en el local.</p>}

            {delivery === "HOME" && (
              <div className="checkout-address">
                <div className="form-row">
                  <TextField label="Calle" name="delivery.street" autoComplete="address-line1" required maxLength={120} />
                  <TextField label="Número" name="delivery.streetNumber" required maxLength={10} />
                </div>
                <div className="form-row">
                  <TextField label="Piso (opcional)" name="delivery.floor" maxLength={10} />
                  <TextField label="Depto. (opcional)" name="delivery.apartment" maxLength={10} />
                </div>
                <div className="form-row">
                  <TextField label="Ciudad" name="delivery.city" autoComplete="address-level2" required maxLength={80} />
                  <SelectField label="Provincia" name="delivery.provinceCode" defaultValue="" options={[{ value: "", label: "Elegí una provincia" }, ...provinces]} required />
                  <TextField label="Código postal" name="delivery.postalCode" autoComplete="postal-code" required maxLength={8} hint="Ej.: 5000 o X5000ABC" />
                </div>
              </div>
            )}
            {delivery === "PICKUP" && pickup && (
              <div className="alert alert-info">
                <strong>Retiro en:</strong> {pickup.address}
                {pickup.hours && (
                  <>
                    <br />
                    <strong>Horarios:</strong> {pickup.hours}
                  </>
                )}
                <br />
                Te contactamos cuando el pedido esté listo para retirar.
              </div>
            )}
          </section>

          <section className="card checkout-step">
            <h2>3. Pago</h2>
            <fieldset className="choice-group">
              <legend className="visually-hidden">Medio de pago</legend>
              <Choice name="paymentMethod" value="TRANSFER" checked={payment === "TRANSFER"} onChange={() => choosePayment("TRANSFER")} title={PAYMENT_LABELS.TRANSFER}>
                {transferDiscountPercent ? `${transferDiscountPercent}% OFF · ` : ""}Al confirmar te mostramos los datos de la cuenta.
              </Choice>
              {cashEnabled && (
                <Choice name="paymentMethod" value="CASH" checked={cashSelected} onChange={() => choosePayment("CASH")} title={PAYMENT_LABELS.CASH}>
                  {cashDiscountPercent ? `${cashDiscountPercent}% OFF · ` : ""}Pagás al retirar en el local (solo con retiro).
                </Choice>
              )}
            </fieldset>
          </section>

          <section className="card checkout-step">
            <TextAreaField label="Notas para el pedido (opcional)" name="customerNotes" maxLength={500} rows={3} />
          </section>
        </div>

        <aside className="card checkout-aside" aria-label="Tu pedido">
          <h2>Tu pedido</h2>
          {quoteError && (
            <>
              <p className="alert alert-error" role="alert">
                {quoteError}
              </p>
              <button type="button" className="btn btn-secondary btn-sm quote-retry" onClick={refresh}>
                Reintentar
              </button>
            </>
          )}
          {quote && (
            <>
              <ul className="checkout-lines">
                {quote.lines.map((l) => (
                  <li key={l.variantId}>
                    <span className="checkout-line-img">{l.image && <Image src={l.image} alt="" width={56} height={56} sizes="56px" />}</span>
                    <span className="checkout-line-name">
                      {l.productName}
                      <span className="muted">
                        {[l.color, l.size].filter(Boolean).join(" / ")} · x{l.quantity}
                      </span>
                    </span>
                    <span>{formatARS(l.total)}</span>
                  </li>
                ))}
              </ul>
              <CartSummary quote={quote} shipping paymentLabel={PAYMENT_LABELS[quotedPaymentMethod ?? payment]} />
            </>
          )}
          <button type="submit" className="btn btn-primary btn-block" disabled={pending || loading || !quote} aria-busy={pending}>
            {pending ? "Enviando pedido…" : "Confirmar pedido"}
          </button>
          <p className="field-hint checkout-terms">
            Reservamos los productos cuando se acredita el pago. <Link href="/carrito">Modificar carrito</Link>
          </p>
          <PrivacyNote policyPublished={privacyPublished}>
            Usamos tus datos solo para gestionar el pedido, el pago y la entrega. Los de entrega se comparten con Correo Argentino si elegís envío.
          </PrivacyNote>
        </aside>
      </form>
    </FormStateProvider>
  );
}

function Choice({
  name,
  value,
  checked,
  onChange,
  title,
  children,
  disabled,
}: {
  name: string;
  value: string;
  checked: boolean;
  onChange: () => void;
  title: string;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <label className="choice" data-disabled={disabled || undefined}>
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} disabled={disabled} />
      <span>
        <strong>{title}</strong>
        <span className="choice-detail">{children}</span>
      </span>
    </label>
  );
}
