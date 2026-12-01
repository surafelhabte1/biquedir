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
          <a
            href={cycleHref(activeCycle)}
            style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", color: "var(--ui-primary)", fontWeight: 700, textDecoration: "underline" }}
          >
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
      <ul className="card-grid">{matchingCycles.map(cycle => (
        <li key={cycle.equbCycleId}>
          <a className="entity-card" href={cycleHref(cycle)}>
            <span className="entity-card-titles" style={{ gap: "0.7rem" }}>
              <span className="entity-card-name">{cycleListGroup(cycle.lifecycleStatus) === "finished" ? t("Started") : t("Starts")} — {cycle.startsOn ? formatDate(cycle.startsOn, t.locale) : cycle.createdAt ? formatDate(cycle.createdAt, t.locale) : "—"}</span>
              <span className="entity-card-sub" style={{ fontSize: "1.05rem", fontWeight: 600, color: "var(--ui-text)", gap: "0.75rem" }}><StatusBadge status={cycle.lifecycleStatus} /> {cycle.participantCount ?? 0} member{(cycle.participantCount ?? 0) === 1 ? "" : "s"}</span>
              <span className="entity-card-sub" style={{ fontSize: "1.05rem", fontWeight: 600, color: "var(--ui-text)" }}>{cycleListGroup(cycle.lifecycleStatus) === "finished" ? t("Ended") : t("Ends")} — {cycle.endsOn ? formatDate(cycle.endsOn, t.locale) : "—"}</span>
            </span>
            <span className="entity-card-foot">
              <span className="entity-card-open">{cycle.lifecycleStatus === "READY" ? t("Continue setup") : t("Open")}</span>
              <span className="entity-card-arrow" aria-hidden="true">→</span>
            </span>
          </a>
        </li>
      ))}</ul>
    ) : (
        <EmptyState title={visibleCycles.length ? t("No matching dates") : tab === "active" ? t("No active EQUB") : t("No history yet")}>
        {visibleCycles.length ? t("Try another date.") : tab === "active" ? t("Set up an EQUB to begin managing contributions and members.") : t("Finished EQUB records will appear here.")}
      </EmptyState>
    )}
  </div>;
}
