"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import type { NavigationItem } from "./navigation";

export function PrimaryNavigation({ context, items }: { context: string; items: NavigationItem[] }) {
  const pathname = usePathname();
  const [expanded, setExpanded] = useState(false);
  return <aside className="primary-navigation" data-expanded={expanded}><button className="navigation-toggle" type="button" aria-expanded={expanded} aria-controls="primary-navigation-links" onClick={() => setExpanded(value => !value)}>Primary navigation</button><nav id="primary-navigation-links" aria-label={`${context} primary navigation`}><ul>{items.map((item, index) => <li key={item.href}>{item.group && item.group !== items[index - 1]?.group && <span className="navigation-group">{item.group}</span>}<a href={item.href} aria-current={pathname === item.href.split("?")[0] ? "page" : undefined}>{item.label}</a></li>)}</ul></nav></aside>;
}
