export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const tone = status === "ACTIVE" ? "success" : status === "SETUP" ? "warning" : "neutral";
  return <span data-slot="badge" className={`ui-badge ui-badge--${tone}`}>{label ?? status.charAt(0) + status.slice(1).toLowerCase()}</span>;
}
