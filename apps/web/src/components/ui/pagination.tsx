"use client";

import { Button } from "./button";
import { Select } from "./select";

export type PaginationProps = {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  pageSizeOptions?: number[];
};

function PaginationIcon({ type }: { type: "first" | "previous" | "next" | "last" }) {
  const path = {
    first: <><path d="m11 17-5-5 5-5" /><path d="m18 17-5-5 5-5" /></>,
    previous: <path d="m15 18-6-6 6-6" />,
    next: <path d="m9 18 6-6-6-6" />,
    last: <><path d="m13 17 5-5-5-5" /><path d="m6 17 5-5-5-5" /></>,
  }[type];
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{path}</svg>;
}

export function Pagination({ currentPage, totalPages, totalItems, pageSize, onPageChange, onPageSizeChange, pageSizeOptions = [1, 5, 10, 15, 20, 25, 30, 35, 50, 100] }: PaginationProps) {
  const startItem = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalItems);
  const pages: (number | "...")[] = [];
  if (totalPages <= 5) {
    for (let page = 1; page <= totalPages; page++) pages.push(page);
  } else {
    pages.push(1);
    if (currentPage > 3) pages.push("...");
    for (let page = Math.max(2, currentPage - 1); page <= Math.min(totalPages - 1, currentPage + 1); page++) pages.push(page);
    if (currentPage < totalPages - 2) pages.push("...");
    pages.push(totalPages);
  }

  return (
    <nav className="ui-pagination" data-slot="pagination" aria-label="Table pagination">
      <span className="ui-pagination-total">Showing {startItem}-{endItem} of {totalItems} results</span>
      <div className="ui-pagination-controls">
        <label className="ui-pagination-size"><span>Rows:</span><Select aria-label="Rows per page" value={String(pageSize)} onChange={(event) => onPageSizeChange(Number(event.target.value))}>{pageSizeOptions.map((size) => <option key={size} value={size}>{size}</option>)}</Select></label>
        <div className="ui-pagination-buttons">
          <Button type="button" variant="secondary" className="ui-pagination-button" aria-label="First page" title="First page" disabled={currentPage === 1} onClick={() => onPageChange(1)}><PaginationIcon type="first" /></Button>
          <Button type="button" variant="secondary" className="ui-pagination-button" aria-label="Previous page" title="Previous page" disabled={currentPage === 1} onClick={() => onPageChange(currentPage - 1)}><PaginationIcon type="previous" /></Button>
          {pages.map((page, index) => page === "..." ? <span key={`ellipsis-${index}`} className="ui-pagination-ellipsis" aria-hidden="true">...</span> : <Button type="button" key={page} variant={page === currentPage ? "primary" : "secondary"} className="ui-pagination-button" aria-label={`Page ${page}`} aria-current={page === currentPage ? "page" : undefined} onClick={() => onPageChange(page)}>{page}</Button>)}
          <Button type="button" variant="secondary" className="ui-pagination-button" aria-label="Next page" title="Next page" disabled={currentPage === totalPages} onClick={() => onPageChange(currentPage + 1)}><PaginationIcon type="next" /></Button>
          <Button type="button" variant="secondary" className="ui-pagination-button" aria-label="Last page" title="Last page" disabled={currentPage === totalPages} onClick={() => onPageChange(totalPages)}><PaginationIcon type="last" /></Button>
        </div>
      </div>
    </nav>
  );
}
