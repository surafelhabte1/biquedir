import { Skeleton, TableSkeleton } from "./skeleton";

/**
 * Placeholder while a part of a page loads its data. Shows skeleton rows shaped like a
 * list, with the label as a small caption (and for screen readers).
 */
export function LoadingState({ label = "Loading...", variant = "rows" }: { label?: string; variant?: "rows" | "table" }) {
  return <div className="ui-loading" data-slot="skeleton" role="status" aria-live="polite" aria-busy="true">
    {variant === "table"
      ? <TableSkeleton rows={5} toolbar={false} />
      : <div className="ui-loading-rows" aria-hidden="true">
        {[92, 78, 85, 64].map((width, index) => <div className="ui-loading-row" key={index}>
          <Skeleton width={32} height={32} radius={999} />
          <span className="ui-loading-row-lines">
            <Skeleton width={`${width}%`} height={12} />
            <Skeleton width={`${width - 30}%`} height={10} />
          </span>
        </div>)}
      </div>}
    <span className="ui-loading-caption">{label}</span>
  </div>;
}
