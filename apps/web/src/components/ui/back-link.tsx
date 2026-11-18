// Reusable top-left back navigation. Reach for this wherever a drill-in page
// needs a way back. Pass `onClick` to go to the previous page (e.g. router.back());
// `href` stays as the fallback destination for new-tab/no-history cases.
export function BackLink({ href, label = "Back", onClick }: { href: string; label?: string; onClick?: () => void }) {
  return (
    <a className="ui-back-link" href={href} onClick={onClick ? (e) => { e.preventDefault(); onClick(); } : undefined}>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15 18l-6-6 6-6" /></svg>
      {label}
    </a>
  );
}
