"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button } from "./button";
import { DataTable } from "./table";
import { Field } from "./field";
import { Input } from "./input";
import { Select } from "./select";
import { Pagination } from "./pagination";

export type DirectoryFilterOption = { value: string; label: string };
export type DirectorySelectFilter = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: DirectoryFilterOption[];
  allValue?: string;
  allLabel?: string;
  includeAllOption?: boolean;
};

export function DirectorySearchBar({
  value,
  onChange,
  placeholder = "Search",
  className = "",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return <label className={`ui-directory-search ${className}`.trim()}>
    <span className="ui-directory-search-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" /><path d="m16 16 4.5 4.5" /></svg></span>
    <Input type="search" value={value} placeholder={placeholder} aria-label={placeholder} onChange={(event) => onChange(event.target.value)} />
  </label>;
}

export function DirectoryFilterOptions({
  filters,
  onClear,
  idPrefix,
}: {
  filters: DirectorySelectFilter[];
  onClear?: () => void;
  idPrefix?: string;
}) {
  const generatedId = useId().replaceAll(":", "");
  const prefix = idPrefix ?? `directory-${generatedId}`;
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const activeCount = filters.filter((filter) => filter.value !== (filter.allValue ?? "ALL")).length;

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) setOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return <div className="ui-directory-filter" ref={containerRef}>
    <Button ref={buttonRef} type="button" variant="secondary" className="ui-directory-filter-trigger" aria-expanded={open} aria-controls={`${prefix}-filters`} onClick={() => setOpen((value) => !value)}>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h16M7 12h10m-7 5h4" /></svg>
      Filter options{activeCount > 0 && <span className="ui-directory-filter-count">{activeCount}</span>}
    </Button>
    {open && <div className="ui-directory-filter-popover" id={`${prefix}-filters`} aria-label="Directory filters">
      {filters.map((filter) => <Field key={filter.id} id={`${prefix}-${filter.id}`} label={filter.label}>
        <Select value={filter.value} onChange={(event) => filter.onChange(event.target.value)}>
        {filter.includeAllOption !== false && <option value={filter.allValue ?? "ALL"}>{filter.allLabel ?? `All ${filter.label.toLocaleLowerCase()}`}</option>}
          {filter.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </Select>
      </Field>)}
      {activeCount > 0 && onClear && <Button type="button" variant="ghost" className="ui-directory-filter-clear" onClick={onClear}>Clear filters</Button>}
    </div>}
  </div>;
}

export function DirectoryToolbar({
  search,
  onSearchChange,
  searchPlaceholder,
  filters,
  onClearFilters,
  idPrefix,
  action,
}: {
  search?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  filters?: DirectorySelectFilter[];
  onClearFilters?: () => void;
  idPrefix?: string;
  action?: ReactNode;
}) {
  return <div className="ui-directory-toolbar" data-slot="toolbar">
    {filters && filters.length > 0 && <DirectoryFilterOptions filters={filters} onClear={onClearFilters} idPrefix={idPrefix} />}
    {search !== undefined && onSearchChange && <DirectorySearchBar value={search} onChange={onSearchChange} placeholder={searchPlaceholder ?? "Search"} />}
    {action && <div className="ui-directory-toolbar-action">{action}</div>}
  </div>;
}

export type DirectoryPaginationProps = {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
};

export function DirectoryTable({
  caption,
  children,
  pagination,
}: {
  caption: string;
  children: ReactNode;
  pagination?: DirectoryPaginationProps;
}) {
  return <div className="ui-directory-results">
    <DataTable caption={caption}>{children}</DataTable>
    {pagination && <Pagination {...pagination} />}
  </div>;
}
