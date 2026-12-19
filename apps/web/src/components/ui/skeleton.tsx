"use client";
import type { CSSProperties } from "react";
import { SpinnerBlock } from "./spinner";

// Loading placeholders. These used to draw shimmering skeleton shapes; every loading state
// now shows a spinner instead. The names and props are kept so existing callers work.

/** One placeholder block (kept for compatibility; not used for loading screens). */
export function Skeleton({ width, height, radius, className = "" }: { width?: number | string; height?: number | string; radius?: number | string; className?: string }) {
  const style: CSSProperties = {};
  if (width !== undefined) style.width = width;
  if (height !== undefined) style.height = height;
  if (radius !== undefined) style.borderRadius = radius;
  return <span className={`ui-skeleton ${className}`.trim()} style={style} aria-hidden="true" />;
}

export type ContentSkeletonVariant = "dashboard" | "table" | "form" | "cards";

/** Spinner while a table loads. */
export function TableSkeleton(_props: { rows?: number; columns?: number; toolbar?: boolean }) {
  return <SpinnerBlock />;
}

/** Spinner while a page's main content loads. */
export function ContentSkeleton(_props: { variant?: ContentSkeletonVariant }) {
  return <SpinnerBlock fill size={56} />;
}

/** Whole-screen spinner shown while a signed-in page loads. */
export function ShellSkeleton({ label }: { variant?: ContentSkeletonVariant; label: string }) {
  return <div className="ui-spinner-screen"><SpinnerBlock label={label} size={56} /></div>;
}
