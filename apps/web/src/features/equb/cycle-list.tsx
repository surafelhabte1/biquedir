"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { EqubCycle } from "../../../../../packages/contracts/src/equb/index";
import { Button, DirectoryTable, DirectoryToolbar, EmptyState, StatusBadge } from "../../components/ui";
import { formatDate } from "../../components/ui/format";
import { cycleListGroup } from "./presentation";

export function CycleList({
  cycles,
  selectedTab,
  tabHref,
  cycleHref,
  canReadParticipants,
  hasMore,
  pending,
  onLoadMore,
}: {
  cycles: EqubCycle[];
  selectedTab: "active" | "finished";
  tabHref: (tab: "active" | "finished") => string;
  cycleHref: (cycle: EqubCycle) => string;
  canReadParticipants: boolean;
  hasMore: boolean;
  pending: boolean;
  onLoadMore: () => void;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const activeCycles = cycles.filter(cycle => cycleListGroup(cycle.lifecycleStatus) === "active");
  const finishedCycles = cycles.filter(cycle => cycleListGroup(cycle.lifecycleStatus) === "finished");
  const visibleCycles = selectedTab === "active" ? activeCycles : finishedCycles;
  const query = search.trim().toLocaleLowerCase();
  const matchingCycles = visibleCycles.filter(cycle => !query || cycle.name.toLocaleLowerCase().includes(query));

  return <div className="ui-stack">
    <DirectoryToolbar search={search} onSearchChange={setSearch} searchPlaceholder={`Search ${selectedTab} cycles`} filters={[{
      id: "cycle-status",
      label: "Cycle status",
      value: selectedTab,
      onChange: value => { if (value === "active" || value === "finished") router.push(tabHref(value)); },
      allValue: "active",
      allLabel: "Active",
      includeAllOption: false,
      options: [{ value: "active", label: "Active" }, { value: "finished", label: "Finished" }],
    }]} />
    {matchingCycles.length ? <>
      <DirectoryTable caption={`${selectedTab === "active" ? "Active" : "Finished"} EQUB cycles`}>
        <thead><tr><th scope="col">Cycle</th><th scope="col">Dates</th><th scope="col">Status</th><th scope="col">Rule version</th><th scope="col">Action</th></tr></thead>
        <tbody>{matchingCycles.map(cycle => <tr key={cycle.equbCycleId}>
          <td><a href={cycleHref(cycle)}><strong>{cycle.name}</strong></a></td>
          <td>{cycle.startsOn ? formatDate(cycle.startsOn) : "Start not set"}{cycle.endsOn && <> – {formatDate(cycle.endsOn)}</>}</td>
          <td><StatusBadge status={cycle.lifecycleStatus} /></td>
          <td>{cycle.snapshot.versionNo}</td>
          <td><a className="ui-button ui-button--ghost" href={cycleHref(cycle)}>{cycle.lifecycleStatus === "DRAFT" ? "Continue setup" : selectedTab === "active" && canReadParticipants ? "View cycle" : "View details"}</a></td>
        </tr>)}</tbody>
      </DirectoryTable>
    </> : <EmptyState title={visibleCycles.length ? "No matching cycles" : selectedTab === "active" ? "No active cycles" : "No finished cycles"}>
      {visibleCycles.length ? "Try a different search." : selectedTab === "active" ? "Create a cycle to begin setting up contributions and participants." : "Finished cycles will appear here when a cycle is closed."}
    </EmptyState>}
    {hasMore && <div className="ui-table-footer"><span className="ui-help">Showing {cycles.length} cycles loaded</span><Button type="button" variant="secondary" disabled={pending} onClick={onLoadMore}>{pending ? "Loading..." : "Load more cycles"}</Button></div>}
  </div>;
}
