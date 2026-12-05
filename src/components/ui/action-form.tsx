"use client";

import { createContext, startTransition, useActionState, useContext, type FormEvent, type ReactNode } from "react";
import type { ActionState } from "@/lib/action-state";

type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;

const FormContext = createContext<{ pending: boolean; state: ActionState }>({ pending: false, state: null });

interface ActionFormProps {
  action: Action;
  children: ReactNode;
  className?: string;
  /** Pide confirmación antes de enviar. */
  confirm?: string;
  /** Muestra el mensaje de éxito (por defecto, sí). */
  showSuccess?: boolean;
  id?: string;
}

/**
 * Formulario para server actions. Envía con startTransition en lugar de usar el atributo `action`,
 * para que React no vacíe los campos cuando la validación falla.
 */
export function ActionForm({ action, children, className, confirm, showSuccess = true, id }: ActionFormProps) {
  const [state, formAction, pending] = useActionState(action, null);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (confirm && !window.confirm(confirm)) return;
    const formData = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    startTransition(() => formAction(formData));
  }

  return (
    <form onSubmit={onSubmit} className={className} id={id} noValidate>
      <FormContext.Provider value={{ pending, state }}>
        <FormMessage state={state} showSuccess={showSuccess} />
        {children}
      </FormContext.Provider>
    </form>
  );
}

function FormMessage({ state, showSuccess }: { state: ActionState; showSuccess: boolean }) {
  if (!state?.message || (state.ok && !showSuccess)) return null;
  return (
    <div className={`alert ${state.ok ? "alert-success" : "alert-error"}`} role={state.ok ? "status" : "alert"}>
      {state.message}
      {state.details && state.details.length > 0 && (
        <ul>
          {state.details.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Para formularios que no usan ActionForm pero quieren mostrar errores por campo con los mismos componentes. */
export function FormStateProvider({ pending, state, children }: { pending: boolean; state: ActionState; children: ReactNode }) {
  return <FormContext.Provider value={{ pending, state }}>{children}</FormContext.Provider>;
}

export function useFormState() {
  return useContext(FormContext);
}

export function SubmitButton({
  children,
  className = "btn btn-primary",
  name,
  value,
  pendingLabel = "Guardando…",
}: {
  children: ReactNode;
  className?: string;
  name?: string;
  value?: string;
  pendingLabel?: string;
}) {
  const { pending } = useFormState();
  return (
    <button type="submit" className={className} disabled={pending} aria-busy={pending} name={name} value={value}>
      {pending ? pendingLabel : children}
    </button>
  );
}

/** Mensaje de error de un campo, si la última respuesta lo trae. */
export function FieldError({ name }: { name: string }) {
  const { state } = useFormState();
  const message = state?.fieldErrors?.[name];
  return message ? (
    <span className="field-error" id={`${name}-error`}>
      {message}
    </span>
  ) : null;
}
