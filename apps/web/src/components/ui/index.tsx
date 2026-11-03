import {
  cloneElement,
  forwardRef,
  type ReactElement,
  type ReactNode,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
} from "react";
export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
}>(function Button({ variant = "primary", className = "", ...props }, ref) {
  return <button ref={ref} className={`ui-button ui-button--${variant} ${className}`} {...props} />;
});
export function Input({
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`ui-control ${className}`} {...props} />;
}
export function Select({
  className = "",
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={`ui-control ${className}`} {...props} />;
}
export function Field({
  id,
  label,
  optional,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  optional?: boolean;
  hint?: string;
  error?: string;
  children: ReactElement;
}) {
  const describedBy =
    [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") ||
    undefined;
  return (
    <div className="ui-field">
      <label htmlFor={id}>
        {label}
        {optional && <span className="ui-optional">Optional</span>}
      </label>
      {cloneElement(
        children as ReactElement<{
          id: string;
          "aria-describedby"?: string;
          "aria-invalid"?: boolean;
        }>,
        { id, "aria-describedby": describedBy, "aria-invalid": !!error },
      )}
      {hint && (
        <p className="ui-help" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {error && (
        <p className="ui-field-error" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}
export function PageHeader({
  eyebrow,
  title,
  description,
  badge,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  badge?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="ui-page-header">
      <div>
        {eyebrow && <p className="ui-eyebrow">{eyebrow}</p>}
        <div className="ui-title-row">
          <h1>{title}</h1>
          {badge}
        </div>
        {description && <p className="ui-muted">{description}</p>}
      </div>
      {actions && <div className="ui-actions">{actions}</div>}
    </header>
  );
}
export function SectionCard({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="ui-card">
      <div className="ui-section-header">
        <div>
          <h2>{title}</h2>
          {description && <p className="ui-muted">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}
export function SummaryMetric({
  label,
  value,
  hint,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
}) {
  return (
    <div className="ui-metric">
      <span className="ui-muted">{label}</span>
      <strong>{value}</strong>
      {hint && <span className="ui-help">{hint}</span>}
    </div>
  );
}
export function StatusBadge({ status }: { status: string }) {
  const tone =
    status === "ACTIVE"
      ? "success"
      : status === "SETUP"
        ? "warning"
        : "neutral";
  return (
    <span className={`ui-badge ui-badge--${tone}`}>
      {status.charAt(0) + status.slice(1).toLowerCase()}
    </span>
  );
}
export function Notice({
  tone = "info",
  children,
  onDismiss,
}: {
  tone?: "success" | "error" | "info";
  children: ReactNode;
  onDismiss?: () => void;
}) {
  return (
    <div
      className={`ui-notice ui-notice--${tone}`}
      role={tone === "error" ? "alert" : "status"}
    >
      <div>{children}</div>
      {onDismiss && (
        <Button
          variant="ghost"
          aria-label="Dismiss notification"
          onClick={onDismiss}
        >
          Dismiss
        </Button>
      )}
    </div>
  );
}
export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="ui-empty">
      <span className="ui-empty-mark" aria-hidden="true">
        ◇
      </span>
      <h2>{title}</h2>
      <p className="ui-muted">{children}</p>
      {action}
    </div>
  );
}
export function DataTable({
  caption,
  children,
}: {
  caption: string;
  children: ReactNode;
}) {
  return (
    <div
      className="ui-table-scroll"
      tabIndex={0}
      role="region"
      aria-label={caption}
    >
      <table className="ui-table">
        <caption className="visually-hidden">{caption}</caption>
        {children}
      </table>
    </div>
  );
}

export { DirectoryFilterOptions, DirectorySearchBar, DirectoryTable, DirectoryToolbar } from "./directory";
export type { DirectoryFilterOption, DirectoryPaginationProps, DirectorySelectFilter } from "./directory";
export { Pagination } from "./pagination";
export type { PaginationProps } from "./pagination";
export function Tabs({
  items,
}: {
  items: { label: string; href: string; current: boolean }[];
}) {
  return (
    <nav className="ui-tabs" aria-label="Workspace views">
      {items.map((item) => (
        <a
          href={item.href}
          aria-current={item.current ? "page" : undefined}
          key={item.href}
        >
          {item.label}
        </a>
      ))}
    </nav>
  );
}
export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="ui-loading" role="status">
      <span className="ui-loading-mark" aria-hidden="true" />
      {label}
    </div>
  );
}
