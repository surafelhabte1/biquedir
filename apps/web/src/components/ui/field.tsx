import { cloneElement, type ReactElement } from "react";
import { cn } from "./utils";
import { T } from "../../i18n/t";

export function Field({
  id,
  label,
  required,
  hint,
  error,
  className,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  optional?: boolean;
  hint?: string;
  error?: string;
  className?: string;
  children: ReactElement;
}) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("ui-field", className)} data-slot="field">
      <label htmlFor={id}>
        <T text={label} />
        {required && <span className="ui-required" aria-hidden="true"> *</span>}
      </label>
      {cloneElement(children as ReactElement<{ id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }>, {
        id,
        "aria-describedby": describedBy,
        "aria-invalid": !!error,
      })}
      {hint && <p className="ui-help" id={`${id}-hint`}><T text={hint} /></p>}
      {error && <p className="ui-field-error" id={`${id}-error`} role="alert"><T text={error} /></p>}
    </div>
  );
}
