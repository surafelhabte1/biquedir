import { cloneElement, type ReactElement } from "react";

export function Field({
  id,
  label,
  required,
  optional,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  optional?: boolean;
  hint?: string;
  error?: string;
  children: ReactElement;
}) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div className="ui-field" data-slot="field">
      <label htmlFor={id}>
        {label}
        {required && <span className="ui-required" aria-hidden="true"> *</span>}
        {optional && <span className="ui-optional">Optional</span>}
      </label>
      {cloneElement(children as ReactElement<{ id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }>, {
        id,
        "aria-describedby": describedBy,
        "aria-invalid": !!error,
      })}
      {hint && <p className="ui-help" id={`${id}-hint`}>{hint}</p>}
      {error && <p className="ui-field-error" id={`${id}-error`} role="alert">{error}</p>}
    </div>
  );
}
