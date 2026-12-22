"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "../../i18n/client";

/**
 * Rich text for meeting decisions, matching the mobile editor: bold, italic,
 * underline, bullet and numbered lists. It saves the same HTML the mobile app
 * saves (<html><p>…</p></html> with b, i, u, ul, ol, li, br), so a decision
 * written on either looks the same on both. Text without formatting is saved
 * as plain text, as before.
 */
const FORMATS = [
  { command: "bold", label: "Bold", icon: <strong aria-hidden="true">B</strong> },
  { command: "italic", label: "Italic", icon: <em aria-hidden="true">I</em> },
  { command: "underline", label: "Underline", icon: <u aria-hidden="true">U</u> },
  { command: "insertUnorderedList", label: "Bullet list", icon: <ListIcon numbered={false} /> },
  { command: "insertOrderedList", label: "Numbered list", icon: <ListIcon numbered /> },
] as const;

function ListIcon({ numbered }: { numbered: boolean }) {
  return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    {numbered
      ? <><text x="2" y="8" fontSize="7" fill="currentColor" stroke="none">1</text><text x="2" y="15" fontSize="7" fill="currentColor" stroke="none">2</text><text x="2" y="22" fontSize="7" fill="currentColor" stroke="none">3</text></>
      : <><circle cx="4" cy="6" r="1.3" fill="currentColor" /><circle cx="4" cy="12" r="1.3" fill="currentColor" /><circle cx="4" cy="18" r="1.3" fill="currentColor" /></>}
    <path d="M9 6h12M9 12h12M9 18h12" />
  </svg>;
}

const escapeText = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const INLINE: Record<string, string> = { b: "b", strong: "b", i: "i", em: "i", u: "u" };
const BLOCKS = new Set(["div", "p", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "pre"]);

/** Inline content of a node, keeping only bold, italic, underline and line breaks. */
function inline(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return escapeText(node.textContent ?? "");
  if (!(node instanceof HTMLElement)) return "";
  const name = node.tagName.toLowerCase();
  if (name === "br") return "<br>";
  let inner = Array.from(node.childNodes).map(inline).join("");
  // Formatting applied with CSS (e.g. pasted spans) is kept as tags.
  const style = node.style;
  if (name === "span" && style) {
    if (style.textDecorationLine.includes("underline") || style.textDecoration.includes("underline")) inner = `<u>${inner}</u>`;
    if (style.fontStyle === "italic") inner = `<i>${inner}</i>`;
    if (style.fontWeight === "bold" || Number(style.fontWeight) >= 600) inner = `<b>${inner}</b>`;
  }
  const tag = INLINE[name];
  return tag && inner ? `<${tag}>${inner}</${tag}>` : inner;
}

function list(element: HTMLElement): string {
  const tag = element.tagName.toLowerCase();
  const items = Array.from(element.children)
    .filter((child) => child.tagName.toLowerCase() === "li")
    .map((item) => `<li>${Array.from(item.childNodes).map((child) => (child instanceof HTMLElement && ["ul", "ol"].includes(child.tagName.toLowerCase()) ? list(child) : inline(child))).join("")}</li>`);
  return items.length ? `<${tag}>${items.join("")}</${tag}>` : "";
}

/** Clean HTML for the editor's content: paragraphs, lists and inline formatting only. */
export function editorHtml(root: HTMLElement) {
  const blocks: string[] = [];
  let pending = "";
  const flush = () => { if (pending) blocks.push(`<p>${pending}</p>`); pending = ""; };
  for (const node of Array.from(root.childNodes)) {
    const name = node instanceof HTMLElement ? node.tagName.toLowerCase() : "";
    if (name === "ul" || name === "ol") { flush(); blocks.push(list(node as HTMLElement)); }
    else if (BLOCKS.has(name)) {
      flush();
      const element = node as HTMLElement;
      // A block that only holds lists (from pasting) keeps them as lists.
      if (element.querySelector("ul, ol")) for (const child of Array.from(element.childNodes)) {
        const childName = child instanceof HTMLElement ? child.tagName.toLowerCase() : "";
        if (childName === "ul" || childName === "ol") { flush(); blocks.push(list(child as HTMLElement)); } else pending += inline(child);
      }
      else blocks.push(`<p>${inline(element) || "<br>"}</p>`);
      flush();
    } else if (name === "br") { pending += "<br>"; flush(); }
    else pending += inline(node);
  }
  flush();
  // Blank lines at the ends are dropped.
  while (blocks.length && /^<p>(<br>)?<\/p>$/.test(blocks[0]!)) blocks.shift();
  while (blocks.length && /^<p>(<br>)?<\/p>$/.test(blocks[blocks.length - 1]!)) blocks.pop();
  return blocks.join("");
}

/** What is saved: plain text when nothing is formatted, otherwise the mobile app's HTML form. */
export function decisionValue(root: HTMLElement) {
  const html = editorHtml(root);
  if (!/<(b|i|u|ul|ol)>/.test(html)) return (root.innerText ?? "").replace(/\n{3,}/g, "\n\n").trim();
  return `<html>${html}</html>`;
}

export function DecisionEditor({ id, name, maxLength = 10000, disabled, "aria-describedby": describedBy, "aria-invalid": invalid }: {
  id?: string;
  name: string;
  maxLength?: number;
  disabled?: boolean;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}) {
  const t = useT();
  const editor = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState("");
  const [active, setActive] = useState<Record<string, boolean>>({});
  const length = value.length;

  const refresh = useCallback(() => {
    const root = editor.current;
    if (!root) return;
    setValue(decisionValue(root));
    const selection = document.getSelection();
    if (selection?.anchorNode && root.contains(selection.anchorNode))
      setActive(Object.fromEntries(FORMATS.map((format) => [format.command, document.queryCommandState(format.command)])));
  }, []);

  useEffect(() => {
    document.addEventListener("selectionchange", refresh);
    return () => document.removeEventListener("selectionchange", refresh);
  }, [refresh]);

  function apply(command: string) {
    if (disabled) return;
    editor.current?.focus();
    document.execCommand(command, false);
    refresh();
  }

  return <div className={`edir-decision-editor${disabled ? " is-disabled" : ""}${invalid ? " is-invalid" : ""}`}>
    <div className="edir-decision-editor__toolbar" role="toolbar" aria-label={t("Text formatting")}>
      {FORMATS.map((format) => <button
        key={format.command}
        type="button"
        className="edir-decision-editor__button"
        aria-label={t(format.label)}
        title={t(format.label)}
        aria-pressed={!!active[format.command]}
        disabled={disabled}
        // Keeps the text selection while the button is clicked.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => apply(format.command)}
      >{format.icon}</button>)}
    </div>
    <div
      ref={editor}
      id={id}
      className="edir-decision-editor__content"
      contentEditable={!disabled}
      suppressContentEditableWarning
      role="textbox"
      aria-multiline="true"
      aria-describedby={describedBy}
      aria-invalid={invalid || undefined}
      data-placeholder={t("Write the decision. Use the buttons for bold text and lists.")}
      onInput={refresh}
      onKeyUp={refresh}
      onMouseUp={refresh}
      onKeyDown={(event) => {
        if (!(event.ctrlKey || event.metaKey)) return;
        const key = event.key.toLowerCase();
        const command = key === "b" ? "bold" : key === "i" ? "italic" : key === "u" ? "underline" : null;
        if (command) { event.preventDefault(); apply(command); }
      }}
      onPaste={(event) => {
        // Pasted text keeps its words, not the other page's styling.
        event.preventDefault();
        document.execCommand("insertText", false, event.clipboardData.getData("text/plain"));
      }}
    />
    <input type="hidden" name={name} value={value} />
    <p className={`edir-decision-editor__count${length > maxLength ? " is-over" : ""}`} aria-live="polite">{length.toLocaleString()} / {maxLength.toLocaleString()}</p>
  </div>;
}
