import { SpinnerBlock } from "./spinner";

/**
 * Spinner while a page loads its data, with the label as a small caption. It sits in the
 * middle of the window like the page-switch spinner (inside a dialog it stays in the dialog).
 */
export function LoadingState({ label = "Loading..." }: { label?: string; variant?: "rows" | "table" }) {
  return <SpinnerBlock caption={label} fill="auto" />;
}
