"use client"; import { useT } from "../../i18n/client";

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
  offerActiveCycleLink = false,
  hideCycleId,
}: {
  cycles: EqubCycle[];
  selectedTab?: "active" | "finished";
  tabHref?: (tab: "active" | "finished") => string;
  cycleHref: (cycle: EqubCycle) => string;
  /** History view: finished cycles only, read-only, with no tabs. */
  historyOnly?: boolean;
  /**
   * Show the "an EQUB is currently active — open it" banner. Only useful when the
   * operator is reviewing a finished cycle and needs a way back to the live one; it
   * stays hidden while they are already working inside the active EQUB.
   */
  offerActiveCycleLink?: boolean;
  /**
   * The cycle already in context (the workspace's current cycle). It is kept out of the
   * history cards so the one you are viewing is not also listed back at you.
   */
  hideCycleId?: string;
}) { const t = useT();
  const [search, setSearch] = useState("");
  const tab = historyOnly ? "finished" : selectedTab;
  const visibleCycles = cycles.filter(cycle => cycleListGroup(cycle.lifecycleStatus) === tab && cycle.equbCycleId !== hideCycleId);
  const query = search.trim().toLocaleLowerCase();
  const matchingCycles = visibleCycles.filter(cycle => !query || equbCycleDate(cycle.createdAt).toLocaleLowerCase().includes(query));
  // History shows finished cycles only; a running cycle is offered as a single link back to
  // it, but only when the operator arrived here from a finished cycle — not while they are
  // already in the active EQUB, where the invitation would just point back at itself.
  const activeCycle = historyOnly && offerActiveCycleLink ? cycles.find(cycle => cycleListGroup(cycle.lifecycleStatus) === "active") : undefined;

  return <div className="ui-stack">
    {activeCycle && (
      <div className="equb-cycle-request-banner" role="status">
        <div className="equb-cycle-request-banner__message">
          <span>{t("An EQUB is currently active.")}</span>
        </div>
        <div className="equb-cycle-request-banner__actions">
          <a className="equb-cycle-request-banner__link" href={cycleHref(activeCycle)}>
            Open it <span aria-hidden="true">→</span>
          </a>
        </div>
      </div>
    )}
    <div className="workspace-search-bar">
      <SearchField value={search} onChange={setSearch} placeholder={t("Find by date")} />
    </div>
    {!historyOnly && tabHref && <Tabs items={[
      { label: t("Active"), href: tabHref("active"), current: tab === "active" },
      { label: t("Finished"), href: tabHref("finished"), current: tab === "finished" },
    ]} />}
    {matchingCycles.length ? (
      <ul className="card-grid equb-cycle-grid">{matchingCycles.map(cycle => {
        const finished = cycleListGroup(cycle.lifecycleStatus) === "finished";
        const members = cycle.participantCount ?? 0;
        return <li key={cycle.equbCycleId}>
          <a className="entity-card equb-cycle-card" href={cycleHref(cycle)}>
            <span className="equb-cycle-card-head">
              <span className="equb-cycle-card-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" focusable="false"><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
              </span>
              <StatusBadge status={cycle.lifecycleStatus} />
              <span className="equb-cycle-card-members">{members} member{members === 1 ? "" : "s"}</span>
            </span>
            <span className="equb-cycle-card-range">
              <span className="equb-cycle-card-date">
                <span className="equb-cycle-card-label">{finished ? t("Started") : t("Starts")}</span>
                <span className="equb-cycle-card-value">{cycle.startsOn ? formatDate(cycle.startsOn, t.locale) : cycle.createdAt ? formatDate(cycle.createdAt, t.locale) : "—"}</span>
              </span>
              <span className="equb-cycle-card-date">
                <span className="equb-cycle-card-label">{finished ? t("Ended") : t("Ends")}</span>
                <span className="equb-cycle-card-value">{cycle.endsOn ? formatDate(cycle.endsOn, t.locale) : "—"}</span>
              </span>
            </span>
            <span className="entity-card-foot">
              <span className="entity-card-open">{cycle.lifecycleStatus === "READY" ? t("Continue setup") : t("Open")}</span>
              <span className="entity-card-arrow" aria-hidden="true">→</span>
            </span>
          </a>
        </li>;
      })}</ul>
    ) : (
        <EmptyState title={visibleCycles.length ? t("No matching dates") : tab === "active" ? t("No active EQUB") : t("No history yet")}>
        {visibleCycles.length ? t("Try another date.") : tab === "active" ? t("Set up an EQUB to begin managing contributions and members.") : t("Finished EQUB records will appear here.")}
      </EmptyState>
    )}
  </div>;
}
