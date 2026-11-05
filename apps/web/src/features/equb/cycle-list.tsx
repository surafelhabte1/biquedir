"use client";

import { useState } from "react";
import type { EqubCycle } from "../../../../../packages/contracts/src/equb/index";
import { EmptyState, StatusBadge, Tabs, SearchField } from "../../components/ui";
import { formatDate } from "../../components/ui/format";
import { cycleListGroup } from "./presentation";

export function CycleList({
  cycles,
  selectedTab,
  tabHref,
  cycleHref,
}: {
  cycles: EqubCycle[];
  selectedTab: "active" | "finished";
  tabHref: (tab: "active" | "finished") => string;
  cycleHref: (cycle: EqubCycle) => string;
}) {
  const [search, setSearch] = useState("");
  const visibleCycles = cycles.filter(cycle => cycleListGroup(cycle.lifecycleStatus) === selectedTab);
  const query = search.trim().toLocaleLowerCase();
  const matchingCycles = visibleCycles.filter(cycle => !query || cycle.name.toLocaleLowerCase().includes(query));

  return <div className="ui-stack">
    <div className="workspace-search-bar">
      <SearchField value={search} onChange={setSearch} placeholder="Search cycles" />
    </div>
    <Tabs items={[
      { label: "Active", href: tabHref("active"), current: selectedTab === "active" },
      { label: "Finished", href: tabHref("finished"), current: selectedTab === "finished" },
    ]} />
    {matchingCycles.length ? (
      <ul className="card-grid">{matchingCycles.map(cycle => (
        <li key={cycle.equbCycleId}>
          <a className="entity-card" href={cycleHref(cycle)}>
            <span className="entity-card-top">
              <span className="entity-avatar" aria-hidden="true">{cycle.name.trim().charAt(0).toUpperCase() || "C"}</span>
              <span className="entity-card-titles">
                <span className="entity-card-name">{cycle.name}</span>
                <span className="entity-card-sub"><StatusBadge status={cycle.lifecycleStatus} /></span>
              </span>
            </span>
            <span className="entity-card-stats">
              <span className="entity-stat"><span className="entity-stat-label">Start</span><span className="entity-stat-value">{cycle.startsOn ? formatDate(cycle.startsOn) : "—"}</span></span>
              <span className="entity-stat"><span className="entity-stat-label">End</span><span className="entity-stat-value">{cycle.endsOn ? formatDate(cycle.endsOn) : "—"}</span></span>
              <span className="entity-stat"><span className="entity-stat-label">Rules</span><span className="entity-stat-value">v{cycle.snapshot.versionNo}</span></span>
            </span>
            <span className="entity-card-foot">
              <span className="entity-card-open">{cycle.lifecycleStatus === "DRAFT" ? "Continue setup" : "Open"}</span>
              <span className="entity-card-arrow" aria-hidden="true">→</span>
            </span>
          </a>
        </li>
      ))}</ul>
    ) : (
      <EmptyState title={visibleCycles.length ? "No matching cycles" : selectedTab === "active" ? "No active cycles" : "No finished cycles"}>
        {visibleCycles.length ? "Try a different search." : selectedTab === "active" ? "Create a cycle to begin setting up contributions and participants." : "Finished cycles will appear here when a cycle is closed."}
      </EmptyState>
    )}
  </div>;
}
