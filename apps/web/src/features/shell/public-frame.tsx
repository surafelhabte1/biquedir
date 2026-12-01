"use client";

import { useT } from "../../i18n/client";
import { LanguageSwitch } from "../../i18n/language-switch";

export function Brand() {
  return <div className="brand" aria-label="BIQUEDIR"><span className="brand-mark" aria-hidden="true">B</span><span className="brand-name">BIQUEDIR</span></div>;
}

export function PublicFrame({ children }: { children: React.ReactNode }) {
  const t = useT();
  return <main className="shell"><div className="shell-top"><Brand /><LanguageSwitch /></div>{children}<footer>{t("Organization management with BIQUEDIR")}</footer></main>;
}
