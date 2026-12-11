"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LOCALE_COOKIE, type Locale } from "./config";
import { useLocale, useT } from "./client";

const OPTIONS: { locale: Locale; code: string; label: string }[] = [
  { locale: "en", code: "EN", label: "English" },
  { locale: "am", code: "\u12A0\u121B", label: "\u12A0\u121B\u122D\u129B" },
];

/** Language dropdown. The choice is saved on this browser for a year. */
export function LanguageSwitch({ className = "" }: { className?: string }) {
  const locale = useLocale();
  const t = useT();
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const current = OPTIONS.find((option) => option.locale === locale) ?? OPTIONS[0]!;

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function choose(next: Locale) {
    setOpen(false);
    if (next === locale || pending) return;
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    startTransition(() => router.refresh());
  }

  return (
    <div ref={rootRef} className={`language-switch ${className}`.trim()} aria-busy={pending}>
      <button
        type="button"
        className="language-switch-trigger"
        aria-label={`${t("Language")}: ${current.label}`}
        aria-expanded={open}
        disabled={pending}
        onClick={() => setOpen((value) => !value)}
      >
        <svg className="language-switch-globe" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="12" cy="12" r="9" />
          <path d="M3.5 9h17M3.5 15h17M12 3c2.2 2.4 3.3 5.4 3.3 9s-1.1 6.6-3.3 9c-2.2-2.4-3.3-5.4-3.3-9S9.8 5.4 12 3Z" />
        </svg>
        <span className="language-switch-current">{current.code}</span>
        <svg className="language-switch-chevron" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="m5 7.5 5 5 5-5" /></svg>
      </button>
      {open && <div className="language-switch-menu" role="group" aria-label={t("Language")}>
        {OPTIONS.map((option) => <button
          key={option.locale}
          type="button"
          lang={option.locale}
          className="language-switch-option"
          aria-pressed={locale === option.locale}
          onClick={() => choose(option.locale)}
        >
          <span className="language-switch-code" aria-hidden="true">{option.code}</span>
          <span className="language-switch-label">{option.label}</span>
          {locale === option.locale && <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="m4 10 4 4 8-8" /></svg>}
        </button>)}
      </div>}
    </div>
  );
}
