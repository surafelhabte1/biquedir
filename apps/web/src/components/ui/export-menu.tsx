"use client";

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Button } from "./button";

export type ExportFormat = "xlsx" | "pdf";
export type ExportTranslate = ((text: string, values?: Record<string, string | number>) => string) & { locale: "en" | "am" };

/** Shared export menu used by table reports that support Excel and printable PDF. */
export function ExportMenu({ count, busy, onExport, t, menuLabel = "Export audit log", buttonTitle, compact = false }: {
  count: number;
  busy: ExportFormat | null;
  onExport: (format: ExportFormat) => void;
  t: ExportTranslate;
  menuLabel?: string;
  buttonTitle?: string;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    root.current?.querySelector<HTMLButtonElement>("[role=menuitem]")?.focus();
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", key); };
  }, [open]);
  const moveFocus = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const items = [...(root.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]") ?? [])];
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    items[(index + (event.key === "ArrowDown" ? 1 : items.length - 1)) % items.length]?.focus();
  };
  const options = [
    { format: "xlsx" as const, label: compact ? t("Excel") : t("Excel (.xlsx)"), hint: t("Spreadsheet you can sort and filter") },
    { format: "pdf" as const, label: t("PDF"), hint: t("Printable report — choose Save as PDF") },
  ];
  return <div className="audit-log-export" ref={root}>
    <Button ref={trigger} type="button" aria-haspopup="menu" aria-expanded={open} disabled={!!busy || count === 0}
      title={buttonTitle ?? t("Exports the {count} events that match the current search and filter.", { count })} onClick={() => setOpen(value => !value)}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" /></svg>
      {busy ? t("Exporting...") : t("Export")}
      <svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
    </Button>
    {open && <div className="audit-log-export-menu" role="menu" aria-label={t(menuLabel)} onKeyDown={moveFocus}>
      {options.map(option => <button key={option.format} type="button" role="menuitem" onClick={() => { setOpen(false); onExport(option.format); }}>
        <strong>{option.label}</strong>{!compact && <small>{option.hint}</small>}
      </button>)}
    </div>}
  </div>;
}
