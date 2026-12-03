"use client";

import { forwardRef, useEffect, useState, type InputHTMLAttributes } from "react";
import { cn } from "./utils";
import { useLocale } from "../../i18n/client";
import { formatEthiopian } from "../../i18n/ethiopian";

/**
 * Text input. Date and date-time pickers stay the browser's own (Gregorian), and show
 * the chosen value in the Ethiopian calendar and clock just below them.
 */
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, onChange, ...props }, ref) {
    const locale = useLocale();
    const isDate = props.type === "date" || props.type === "datetime-local";
    const [current, setCurrent] = useState(String(props.value ?? props.defaultValue ?? ""));
    useEffect(() => {
      if (props.value !== undefined) setCurrent(String(props.value ?? ""));
    }, [props.value]);

    const input = <input
      ref={ref}
      data-slot="input"
      className={cn("ui-control", className)}
      onChange={(event) => { if (isDate) setCurrent(event.target.value); onChange?.(event); }}
      {...props}
    />;
    if (!isDate) return input;

    // A datetime-local value has no zone; it is the user's Addis Ababa time.
    const hint = current
      ? props.type === "date"
        ? formatEthiopian(current, locale, "weekdayDate", "")
        : formatEthiopian(`${current.length === 16 ? `${current}:00` : current}+03:00`, locale, "weekdayDateTime", "")
      : "";
    return <>{input}{hint && <span className="ui-ethiopian-date" aria-live="polite">= {hint}</span>}</>;
  },
);
