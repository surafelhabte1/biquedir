"use client";

import { createContext, useCallback, useContext } from "react";
import { toShortWorkspaceHref, type CurrentWorkspace, type WorkspaceCode } from "../../lib/workspace-url";

export type WorkspaceLinks = {
  codes: WorkspaceCode[];
  /** The workspace the page shows; links without ?edir=/?equb= use it. */
  current?: CurrentWorkspace;
};

const WorkspaceLinksContext = createContext<WorkspaceLinks>({ codes: [] });

export function WorkspaceLinksProvider({ value, children }: { value: WorkspaceLinks; children: React.ReactNode }) {
  return <WorkspaceLinksContext.Provider value={value}>{children}</WorkspaceLinksContext.Provider>;
}

export function useWorkspaceLinks() {
  return useContext(WorkspaceLinksContext);
}

/** Converts long workspace links to the short /edir/ED_0037/... form where the code is known. */
export function useShortHref() {
  const { codes, current } = useWorkspaceLinks();
  return useCallback((href: string) => toShortWorkspaceHref(href, codes, current), [codes, current]);
}
