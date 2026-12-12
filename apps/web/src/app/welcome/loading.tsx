"use client";
// Instant placeholder while we work out which workspace to open after sign-in.
import { PublicFrame } from "../../features/shell/public-frame";
import { Skeleton } from "../../components/ui/skeleton";
import { useT } from "../../i18n/client";

export default function WelcomeLoading() {
  const t = useT();
  return <PublicFrame>
    <section className="card ui-skeleton-welcome" role="status" aria-live="polite" aria-busy="true">
      <span className="visually-hidden">{t("Loading...")}</span>
      <Skeleton width={140} height={11} />
      <Skeleton width="70%" height={26} />
      <Skeleton width="90%" height={13} />
      <div className="ui-skeleton-welcome-grid" aria-hidden="true">
        <Skeleton height={150} radius={16} />
        <Skeleton height={150} radius={16} />
      </div>
    </section>
  </PublicFrame>;
}
