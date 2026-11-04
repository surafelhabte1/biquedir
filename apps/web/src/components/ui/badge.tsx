export function StatusBadge({ status }: { status: string }) {
  const tone = status === "ACTIVE" ? "success" : status === "SETUP" ? "warning" : "neutral";
  return <span data-slot="badge" className={`ui-badge ui-badge--${tone}`}>{status.charAt(0) + status.slice(1).toLowerCase()}</span>;
}
