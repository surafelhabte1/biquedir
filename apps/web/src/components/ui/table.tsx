import type { ReactNode } from "react";
import { T } from "../../i18n/t";

export function DataTable({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <div data-slot="table-container" className="ui-table-scroll" tabIndex={0} role="region" aria-label={caption}>
      <table data-slot="table" className="ui-table"><caption className="visually-hidden"><T text={caption} /></caption>{children}</table>
    </div>
  );
}
