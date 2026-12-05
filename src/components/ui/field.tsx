"use client";

import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { FieldError, useFormState } from "@/components/ui/action-form";

interface BaseProps {
  label: string;
  name: string;
  hint?: ReactNode;
}

function useInvalid(name: string) {
  const { state } = useFormState();
  const invalid = Boolean(state?.fieldErrors?.[name]);
  return { "aria-invalid": invalid || undefined, "aria-describedby": invalid ? `${name}-error` : undefined };
}

export function TextField({ label, name, hint, ...props }: BaseProps & InputHTMLAttributes<HTMLInputElement>) {
  const aria = useInvalid(name);
  return (
    <div className="field">
      <label htmlFor={props.id ?? name}>{label}</label>
      <input id={props.id ?? name} name={name} className="input" {...aria} {...props} />
      {hint && <span className="field-hint">{hint}</span>}
      <FieldError name={name} />
    </div>
  );
}

export function TextAreaField({ label, name, hint, ...props }: BaseProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const aria = useInvalid(name);
  return (
    <div className="field">
      <label htmlFor={props.id ?? name}>{label}</label>
      <textarea id={props.id ?? name} name={name} className="textarea" {...aria} {...props} />
      {hint && <span className="field-hint">{hint}</span>}
      <FieldError name={name} />
    </div>
  );
}

export function SelectField({
  label,
  name,
  hint,
  options,
  ...props
}: BaseProps & SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[] }) {
  const aria = useInvalid(name);
  return (
    <div className="field">
      <label htmlFor={props.id ?? name}>{label}</label>
      <select id={props.id ?? name} name={name} className="select" {...aria} {...props}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {hint && <span className="field-hint">{hint}</span>}
      <FieldError name={name} />
    </div>
  );
}

export function CheckboxField({ label, name, defaultChecked, value = "on" }: { label: string; name: string; defaultChecked?: boolean; value?: string }) {
  return (
    <label className="checkbox">
      <input type="checkbox" name={name} value={value} defaultChecked={defaultChecked} />
      {label}
    </label>
  );
}
