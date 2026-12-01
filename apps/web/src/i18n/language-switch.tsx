"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { LOCALE_COOKIE, type Locale } from "./config";
import { useLocale, useT } from "./client";

const OPTIONS: { locale: Locale; label: string; name: string }[] = [
  { locale: "en", label: "EN", name: "English" },
  { locale: "am", label: "አማ", name: "አማርኛ" },
];

/** English / Amharic toggle. The choice is saved on this browser for a year. */
export function LanguageSwitch({ className = "" }: { className?: string }) {
  const locale = useLocale();
  const t = useT();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function choose(next: Locale) {
    if (next === locale || pending) return;
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    startTransition(() => router.refresh());
  }

  return (
    <div className={`language-switch ${className}`.trim()} role="group" aria-label={t("Language")} aria-busy={pending}>
      {OPTIONS.map((option) => (
        <button
          key={option.locale}
          type="button"
          lang={option.locale}
          title={option.name}
          aria-label={option.name}
          aria-pressed={locale === option.locale}
          disabled={pending}
          onClick={() => choose(option.locale)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
