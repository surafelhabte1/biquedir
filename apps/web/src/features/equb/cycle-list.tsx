"use client";

import { useState } from "react";
import type { EqubCycle } from "../../../../../packages/contracts/src/equb/index";
import { EmptyState, StatusBadge, Tabs, SearchField } from "../../components/ui";
import { formatDate } from "../../components/ui/format";
import { cycleListGroup, equbCycleDate } from "./presentation";

export function CycleList({
  cycles,
  selectedTab = "finished",
  tabHref,
  cycleHref,
  historyOnly = false,
}: {
  cycles: EqubCycle[];
  selectedTab?: "active" | "finished";
  tabHref?: (tab: "active" | "finished") => string;
  cycleHref: (cycle: EqubCycle) => string;
  /** History view: finished cycles only, read-only, with no tabs. */
  historyOnly?: boolean;
}) {
  const [search, setSearch] = useState("");
  const tab = historyOnly ? "finished" : selectedTab;
  const visibleCycles = cycles.filter(cycle => cycleListGroup(cycle.lifecycleStatus) === tab);
  const query = search.trim().toLocaleLowerCase();
  const matchingCycles = visibleCycles.filter(cycle => !query || equbCycleDate(cycle.createdAt).toLocaleLowerCase().includes(query));

  return <div className="ui-stack">
    <div className="workspace-search-bar">
      <SearchField value={search} onChange={setSearch} placeholder="Find by date" />
    </div>
    {!historyOnly && tabHref && <Tabs items={[
      { label: "Active", href: tabHref("active"), current: tab === "active" },
      { label: "Finished", href: tabHref("finished"), current: tab === "finished" },
    ]} />}
    {matchingCycles.length ? (
      <ul className="card-grid">{matchingCycles.map(cycle => (
        <li key={cycle.equbCycleId}>
          <a className="entity-card" href={cycleHref(cycle)}>
            <span className="entity-card-top">
              <span className="entity-avatar" aria-hidden="true">{cycle.createdAt?.slice(0, 4) ?? "—"}</span>
              <span className="entity-card-titles">
                <span className="entity-card-name">{equbCycleDate(cycle.createdAt)}</span>
                <span className="entity-card-sub"><StatusBadge status={cycle.lifecycleStatus} /></span>
              </span>
            </span>
            <span className="entity-card-stats">
              <span className="entity-stat"><span className="entity-stat-label">Start</span><span className="entity-stat-value">{cycle.startsOn ? formatDate(cycle.startsOn) : "-"}</span></span>
              <span className="entity-stat"><span className="entity-stat-label">End</span><span className="entity-stat-value">{cycle.endsOn ? formatDate(cycle.endsOn) : "-"}</span></span>
              <span className="entity-stat"><span className="entity-stat-label">Rules</span><span className="entity-stat-value">v{cycle.snapshot.versionNo}</span></span>
            </span>
            <span className="entity-card-foot">
              <span className="entity-card-open">{cycle.lifecycleStatus === "READY" ? "Continue setup" : "Open"}</span>
              <span className="entity-card-arrow" aria-hidden="true">→</span>
            </span>
          </a>
        </li>
      ))}</ul>
    ) : (
        <EmptyState title={visibleCycles.length ? "No matching dates" : tab === "active" ? "No active EQUB" : "No history yet"}>
        {visibleCycles.length ? "Try another date." : tab === "active" ? "Set up an EQUB to begin managing contributions and members." : "Finished EQUB records will appear here."}
      </EmptyState>
    )}
  </div>;
}
