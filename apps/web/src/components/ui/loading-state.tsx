export function LoadingState({ label = "Loading..." }: { label?: string }) {
  return <div className="ui-loading" data-slot="skeleton" role="status"><span className="ui-loading-mark" aria-hidden="true" />{label}</div>;
}
