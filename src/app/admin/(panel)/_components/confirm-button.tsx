"use client";

import { useState, useTransition, type ReactNode } from "react";
import type { ActionState } from "@/lib/action-state";

/** Botón que ejecuta una server action sin campos (por ejemplo, eliminar), con confirmación. */
export function ConfirmButton({
  action,
  confirm,
  children,
  className = "btn btn-danger btn-sm",
}: {
  action: () => Promise<ActionState>;
  confirm: string;
  children: ReactNode;
  className?: string;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  function run() {
    if (!window.confirm(confirm)) return;
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result && !result.ok) setError(result.message ?? "No se pudo completar la acción.");
    });
  }
  return (
    <>
      <button type="button" className={className} onClick={run} disabled={pending} aria-busy={pending}>
        {pending ? "…" : children}
      </button>
      {error && (
        <span className="field-error" role="alert">
          {error}
        </span>
      )}
    </>
  );
}
