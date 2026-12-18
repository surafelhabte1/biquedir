import { createElement, type ReactNode } from "react";

const formattingTags = new Set([
  "p", "div", "br", "span", "b", "strong", "i", "em", "u", "s", "del",
  "ul", "ol", "li", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "pre", "code",
]);
const discardedTags = new Set([
  "script", "style", "iframe", "object", "embed", "template", "svg", "math",
]);
type ContentNode =
  | { type: "text"; data: string }
  | { type: "tag"; name: string; children: ContentNode[] };

function decodeEntities(value: string) {
  return value
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) => {
      const codePoint = Number.parseInt(hex, 16);
      return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : "";
    })
    .replace(/&#(\d+);?/g, (_, decimal: string) => {
      const codePoint = Number.parseInt(decimal, 10);
      return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : "";
    })
    .replace(/&lt;?;?/gi, "<")
    .replace(/&gt;?;?/gi, ">")
    .replace(/&amp;?;?/gi, "&")
    .replace(/&quot;?;?/gi, '"')
    .replace(/&apos;?;?/gi, "'");
}

function parseSafeNodes(html: string): ContentNode[] {
  const root: ContentNode = { type: "tag", name: "root", children: [] };
  const stack: Array<{ name: string; node: ContentNode & { type: "tag" } }> = [
    { name: "root", node: root as ContentNode & { type: "tag" } },
  ];
  let discardedDepth = 0;
  const withoutComments = html.replace(/<!--[\s\S]*?(?:-->|$)/g, "");
  const tokenPattern = /<\/?([a-z][a-z0-9]*)\b[^>]*>/gi;
  let textStart = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenPattern.exec(withoutComments))) {
    if (match.index > textStart && discardedDepth === 0) {
      const parent = stack.at(-1)!;
      parent.node.children.push({
        type: "text",
        data: decodeEntities(withoutComments.slice(textStart, match.index)),
      });
    }

    const rawTag = match[0];
    const name = match[1].toLowerCase();
    const isClosing = /^<\//.test(rawTag);

    if (discardedDepth > 0) {
      if (discardedTags.has(name)) {
        discardedDepth += isClosing ? -1 : 1;
        if (discardedDepth < 0) discardedDepth = 0;
      }
    } else if (isClosing) {
      if (stack.length > 1 && stack.at(-1)?.name === name) stack.pop();
    } else if (discardedTags.has(name)) {
      discardedDepth = 1;
    } else if (formattingTags.has(name)) {
      const node: ContentNode & { type: "tag" } = {
        type: "tag",
        name,
        children: [],
      };
      stack.at(-1)!.node.children.push(node);
      if (!["br"].includes(name)) stack.push({ name, node });
    }

    textStart = tokenPattern.lastIndex;
  }

  if (textStart < withoutComments.length && discardedDepth === 0) {
    const parent = stack.at(-1)!;
    parent.node.children.push({
      type: "text",
      data: decodeEntities(withoutComments.slice(textStart)),
    });
  }
  return root.children;
}

function renderNodes(nodes: ContentNode[], depth = 0): ReactNode[] {
  if (depth > 50) return [];
  return nodes.map((node, index) => {
    if (node.type === "text") return node.data;
    const children = renderNodes(node.children, depth + 1);
    return node.name === "br"
      ? createElement("br", { key: index })
      : createElement(node.name, { key: index }, children);
  });
}

export function DecisionDetails({ text }: { text: string }) {
  const htmlDocument = text.match(/^\s*<html(?:\s[^>]*)?>([\s\S]*)<\/html>\s*$/i);
  const content = htmlDocument?.[1] ?? text;
  if (!htmlDocument && !/^\s*<(?:p|div|h[1-6]|ul|ol|blockquote)(?:\s|>)/i.test(content)) {
    return createElement("p", { className: "edir-decision-content" }, text);
  }
  return createElement(
    "div",
    { className: "edir-decision-content" },
    renderNodes(parseSafeNodes(content)),
  );
}
