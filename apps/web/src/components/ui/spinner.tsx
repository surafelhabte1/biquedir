"use client";
import { useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { useT } from "../../i18n/client";

/** Three bouncing dots shown while something loads. */
export function Spinner({ size = 48, className = "" }: { size?: number; className?: string }) {
  // size is the width of the whole row of dots.
  return <span className={`ui-spinner ${className}`.trim()} style={{ "--spinner-dot": `${Math.round(size / 4.2)}px` } as React.CSSProperties} aria-hidden="true">
    <span className="ui-spinner-dot" />
    <span className="ui-spinner-dot" />
    <span className="ui-spinner-dot" />
  </span>;
}

// Only one spinner is shown at a time. Every mounted SpinnerBlock registers here; the
// page-level (fill) one wins, otherwise the one that appeared first. The others keep their
// space but stay invisible, so the page does not jump when the visible one goes away.
type Entry = { id: string; fill: boolean };
let entries: Entry[] = [];
const listeners = new Set<() => void>();
function notify() { for (const listener of listeners) listener(); }
function subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
function visibleId() { return (entries.find((entry) => entry.fill) ?? entries[0])?.id ?? null; }

function useOnlySpinner(id: string, fill: boolean) {
  useLayoutEffect(() => {
    entries = [...entries, { id, fill }];
    notify();
    return () => { entries = entries.filter((entry) => entry.id !== id); notify(); };
  }, [id, fill]);
  // Before registration (and on the server) a spinner shows; registration then hides extras.
  const current = useSyncExternalStore(subscribe, visibleId, () => null);
  return current === null || current === id;
}

/**
 * Centered spinner for a loading page or section, announced to screen readers.
 * `caption` is shown under it; `label` is only read aloud.
 * `fill` puts it in the middle of the window (page loading). "auto" does that too, except
 * inside a dialog or drawer, where it stays in place.
 */
export function SpinnerBlock({ label, caption, size, fill = false }: { label?: string; caption?: string; size?: number; fill?: boolean | "auto" }) {
  const t = useT();
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const [inDialog, setInDialog] = useState(false);
  useLayoutEffect(() => {
    if (fill === "auto") setInDialog(Boolean(ref.current?.closest("dialog, [role=\"dialog\"], [role=\"alertdialog\"]")));
  }, [fill]);
  const centered = fill === true || (fill === "auto" && !inDialog);
  const visible = useOnlySpinner(id, centered);
  // Every page-level spinner has the same size and position, so one that replaces another
  // looks like the same spinner.
  return <div ref={ref} className={`ui-spinner-block${centered ? " ui-spinner-block--fill" : ""}${visible ? "" : " ui-spinner-block--hidden"}`} role="status" aria-live="polite" aria-busy="true">
    <Spinner size={size ?? (centered ? 56 : 48)} />
    {caption ? <span className="ui-spinner-caption">{caption}</span> : <span className="visually-hidden">{label ?? t("Loading...")}</span>}
  </div>;
}
