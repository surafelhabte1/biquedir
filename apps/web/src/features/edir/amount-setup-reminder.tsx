"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useT } from "../../i18n/client";
import { Button } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";

/** Set by the sign-in form; the next EDIR page an officer opens shows the pop-up once. */
export const FRESH_SIGN_IN_KEY = "biquedir:amount-setup-reminder";

const LABELS: Record<string, [group: string, label: string]> = {
  CONTRIBUTION_SCHEDULE: ["Regular contributions", "Contribution amount and schedule"],
  "obligationAmounts.PENALTY": ["Obligations", "Penalty Fee"],
  "obligationAmounts.ACCIDENT": ["Obligations", "Accident-related"],
  "obligationAmounts.DONATION": ["Obligations", "Donation"],
  "obligationAmounts.EVENT": ["Obligations", "Event"],
  "penaltyAmounts.MEETING_ABSENCE": ["Penalties", "Absent from meeting"],
  "penaltyAmounts.LATE_CONTRIBUTION": ["Penalties", "Late contribution"],
  "supportAmounts.HEAD_OF_HOUSEHOLD": ["Member support", "Head of household"],
  "supportAmounts.SPOUSE": ["Member support", "Spouse"],
  "supportAmounts.CHILD": ["Member support", "Child"],
  "supportAmounts.FATHER": ["Member support", "Father"],
  "supportAmounts.MOTHER": ["Member support", "Mother"],
};

/**
 * Reminds officers who may set amounts that the EDIR's Amount settings are incomplete:
 * a banner on every EDIR page, and a pop-up once after each sign-in.
 */
export function EdirAmountSetupReminder({ missing, amountSettingsHref }: { missing: string[]; amountSettingsHref: string }) {
  const t = useT();
  const pathname = usePathname();
  const onAmountSettings = pathname.endsWith("/amount-settings");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!missing.length) return;
    let fresh = false;
    try {
      fresh = sessionStorage.getItem(FRESH_SIGN_IN_KEY) === "1";
      if (fresh) sessionStorage.removeItem(FRESH_SIGN_IN_KEY);
    } catch {
      // Storage unavailable: the banner still shows.
    }
    if (fresh && !onAmountSettings) setOpen(true);
  }, [missing.length, onAmountSettings]);

  if (!missing.length) return null;
  const groups = new Map<string, string[]>();
  for (const key of missing) {
    const [group, label] = LABELS[key] ?? ["Other", key];
    groups.set(group, [...(groups.get(group) ?? []), label]);
  }
  const count = missing.length;
  const summary = count === 1
    ? t("1 amount is not set yet.")
    : t("{count} amounts are not set yet.", { count });

  return <>
    <aside className="edir-subscription-expiry-reminder edir-amount-setup-reminder" role="status">
      <div>
        <strong>{t("Finish your Amount settings")}</strong>
        <span>{summary} {t("Contributions, Penalty Fees and support payments use these amounts.")}</span>
      </div>
      {!onAmountSettings && <a href={amountSettingsHref}>{t("Fill them in")}</a>}
    </aside>
    {open && <Dialog title={t("Finish your Amount settings")} description={summary} onClose={() => setOpen(false)}>
      <div className="edir-amount-setup-missing">
        {[...groups].map(([group, labels]) => <section key={group}>
          <h4>{t(group)}</h4>
          <ul>{labels.map((label) => <li key={label}>{t(label)}</li>)}</ul>
        </section>)}
      </div>
      <div className="ui-dialog-footer">
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{t("Later")}</Button>
        <a className="ui-button ui-button--primary" href={amountSettingsHref}>{t("Go to Amount settings")}</a>
      </div>
    </Dialog>}
  </>;
}
