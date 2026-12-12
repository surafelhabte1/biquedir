import { getT } from "../../../i18n/server";
import type { PublicMaintenanceState } from "../../../lib/maintenance";

function formatDate(value: string | null, locale: string) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export async function MaintenanceScreen({ state }: { state: PublicMaintenanceState }) {
  const t = await getT();
  return <div className="maintenance-lock" data-maintenance-server-screen role="alertdialog" aria-modal="true" aria-labelledby="maintenance-title">
    <section className="maintenance-lock__card">
      <div className="maintenance-lock__mark" aria-hidden="true">B</div>
      <p className="maintenance-lock__eyebrow">BIQUEDIR</p>
      <h1 id="maintenance-title">{t("System maintenance")}</h1>
      <p className="maintenance-lock__lead">{t("BIQUEDIR is temporarily unavailable while we make system improvements.")}</p>
      {state.reason && <p className="maintenance-lock__reason">{state.reason}</p>}
      {state.endsAt && <p className="maintenance-lock__time">{t("Expected to finish: {date}", { date: formatDate(state.endsAt, t.locale) })}</p>}
    </section>
  </div>;
}
