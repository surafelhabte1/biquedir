"use client";

import { useT } from "../../i18n/client";

export function SmsQuotaBanner({ href }: { href: string }) {
  const t = useT();
  return <aside className="edir-subscription-expiry-reminder sms-quota-banner" role="alert">
    <div>
      <strong>{t("SMS limit reached")}</strong>
      <span>{t("Your plan's SMS allowance is used up. New text messages are paused. Ask your platform administrator to subscribe to an SMS add-on.")}</span>
    </div>
    <a href={href}>{t("View subscription options")}</a>
  </aside>;
}
