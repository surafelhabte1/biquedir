// Reusable top-left back navigation. Reach for this wherever a drill-in page
// needs a way back to its parent list.
export function BackLink({ href, label = "Back" }: { href: string; label?: string }) {
  return (
    <a className="ui-back-link" href={href}>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15 18l-6-6 6-6" /></svg>
      {label}
    </a>
  );
}
