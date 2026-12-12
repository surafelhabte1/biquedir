import type { CSSProperties } from "react";

/** One shimmering placeholder block. Decorative: the surrounding status carries the label. */
export function Skeleton({ width, height, radius, className = "" }: { width?: number | string; height?: number | string; radius?: number | string; className?: string }) {
  const style: CSSProperties = {};
  if (width !== undefined) style.width = width;
  if (height !== undefined) style.height = height;
  if (radius !== undefined) style.borderRadius = radius;
  return <span className={`ui-skeleton ${className}`.trim()} style={style} aria-hidden="true" />;
}

export type ContentSkeletonVariant = "dashboard" | "table" | "form" | "cards";

function MetricTiles({ count = 4 }: { count?: number }) {
  return <div className="ui-skeleton-metrics">
    {Array.from({ length: count }, (_, i) => <div className="ui-skeleton-card ui-skeleton-metric" key={i}>
      <Skeleton width="55%" height={12} />
      <Skeleton width="35%" height={28} />
      <Skeleton width="70%" height={10} />
    </div>)}
  </div>;
}

/** Table-shaped placeholder: toolbar, header row and body rows. */
export function TableSkeleton({ rows = 8, columns = 5, toolbar = true }: { rows?: number; columns?: number; toolbar?: boolean }) {
  const widths = ["70%", "45%", "60%", "40%", "55%", "50%"];
  return <div className="ui-skeleton-table">
    {toolbar && <div className="ui-skeleton-toolbar">
      <Skeleton width={150} height={38} radius={999} />
      <Skeleton className="ui-skeleton-grow" height={40} radius={999} />
      <Skeleton width={130} height={40} radius={10} />
    </div>}
    <div className="ui-skeleton-table-frame">
      <div className="ui-skeleton-table-row ui-skeleton-table-head" style={{ "--columns": columns } as CSSProperties}>
        {Array.from({ length: columns }, (_, c) => <Skeleton key={c} width="50%" height={10} />)}
      </div>
      {Array.from({ length: rows }, (_, r) => <div className="ui-skeleton-table-row" style={{ "--columns": columns } as CSSProperties} key={r}>
        {Array.from({ length: columns }, (_, c) => <Skeleton key={c} width={widths[(r + c) % widths.length]} height={12} />)}
      </div>)}
    </div>
  </div>;
}

function FormSkeleton() {
  return <div className="ui-skeleton-card">
    <Skeleton width={180} height={18} />
    <div className="ui-skeleton-form">
      {Array.from({ length: 8 }, (_, i) => <div className="ui-skeleton-field" key={i}>
        <Skeleton width="40%" height={11} />
        <Skeleton width="100%" height={42} radius={10} />
      </div>)}
    </div>
  </div>;
}

function CardsSkeleton() {
  return <div className="ui-skeleton-cards">
    {Array.from({ length: 6 }, (_, i) => <div className="ui-skeleton-card" key={i}>
      <Skeleton width={44} height={44} radius={12} />
      <Skeleton width="65%" height={18} />
      <Skeleton width="45%" height={12} />
      <Skeleton width="80%" height={12} />
    </div>)}
  </div>;
}

/** Placeholder for a page's main content, shaped like the page that is loading. */
export function ContentSkeleton({ variant = "table" }: { variant?: ContentSkeletonVariant }) {
  if (variant === "dashboard") return <div className="ui-skeleton-page">
    <MetricTiles count={5} />
    <div className="ui-skeleton-two">
      <div className="ui-skeleton-card"><Skeleton width="45%" height={16} />{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} width={`${85 - i * 10}%`} height={12} />)}</div>
      <div className="ui-skeleton-card"><Skeleton width="45%" height={16} />{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} width={`${75 - i * 8}%`} height={12} />)}</div>
    </div>
    <div className="ui-skeleton-card ui-skeleton-chart"><Skeleton width="30%" height={16} /><Skeleton width="100%" height={180} radius={12} /></div>
  </div>;
  if (variant === "form") return <div className="ui-skeleton-page"><FormSkeleton /></div>;
  if (variant === "cards") return <div className="ui-skeleton-page"><Skeleton width="min(520px, 100%)" height={44} radius={999} className="ui-skeleton-center" /><CardsSkeleton /></div>;
  return <div className="ui-skeleton-page"><div className="ui-skeleton-card"><TableSkeleton /></div></div>;
}

/**
 * Whole-screen placeholder shown while a signed-in page loads: sidebar, header and content.
 * It uses the real shell classes, so sizes, the sidebar colour and the mobile layout match.
 */
export function ShellSkeleton({ variant, label }: { variant?: ContentSkeletonVariant; label: string }) {
  return <div className="application-shell ui-shell-skeleton" role="status" aria-live="polite" aria-busy="true">
    <span className="visually-hidden">{label}</span>
    <aside className="primary-navigation" aria-hidden="true">
      <div className="sidebar-brand ui-skeleton-brand">
        <Skeleton width={30} height={30} radius={8} className="ui-skeleton--on-dark" />
        <span className="ui-skeleton-brand-text">
          <Skeleton width={120} height={12} className="ui-skeleton--on-dark" />
          <Skeleton width={60} height={9} className="ui-skeleton--on-dark" />
        </span>
      </div>
      <div className="ui-skeleton-nav">
        {[70, 55, 80, 60, 50, 75, 65, 58, 72, 52].map((w, i) => <div className="ui-skeleton-nav-item" key={i}>
          <Skeleton width={20} height={20} radius={6} className="ui-skeleton--on-dark" />
          <Skeleton width={`${w}%`} height={11} className="ui-skeleton--on-dark" />
        </div>)}
      </div>
    </aside>
    <div className="application-main">
      <header className="application-header" aria-hidden="true">
        <div className="header-title-group ui-skeleton-title">
          <Skeleton width={160} height={20} />
          <Skeleton width={110} height={11} />
        </div>
        <div className="header-actions">
          <Skeleton width={36} height={36} radius={999} />
          <Skeleton width={64} height={36} radius={999} />
          <Skeleton width={36} height={36} radius={999} />
          <Skeleton width={40} height={40} radius={999} />
        </div>
      </header>
      <main className="application-content" aria-hidden="true">
        <ContentSkeleton variant={variant} />
      </main>
    </div>
  </div>;
}
