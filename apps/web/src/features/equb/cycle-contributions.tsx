"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { EqubCycle, EqubContributionActivity, EqubContributionPeriodItem } from "../../../../../packages/contracts/src/equb/index";
import { Button, DataTable, EmptyState, Field, Input, LoadingState, Notice, SectionCard, Select, StatusBadge, SummaryMetric } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { formatDate } from "../../components/ui/format";
import { formErrors } from "../../components/ui/forms";
import { equbRequest } from "./request";

export function CycleContributions({
  tenantId,
  workspaceId,
  cycle,
}: {
  tenantId: string;
  workspaceId: string;
  cycle: EqubCycle;
}) {
  const path = `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/cycles/${encodeURIComponent(cycle.equbCycleId)}`;
  const [activity, setActivity] = useState<EqubContributionActivity>();
  const [detailPeriod, setDetailPeriod] = useState<EqubContributionPeriodItem>();
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editFrequency, setEditFrequency] = useState("MONTHLY");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [success, setSuccess] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function load() {
    setPending(true);
    setError("");
    try {
      const data = await equbRequest<EqubContributionActivity>(`${path}/contributions/activity`);
      setActivity(data);
      setEditFrequency(data.frequencyCode || "MONTHLY");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load contribution activity.");
    } finally {
      setPending(false);
    }
  }

  useEffect(() => {
    void load();
  }, [path]);

  function amount(value?: string, curr = activity?.currency || cycle.snapshot.rules.currency || "ETB") {
    return new Intl.NumberFormat("en-ET", { style: "currency", currency: curr }).format(Number(value ?? 0));
  }

  function formatFrequency(code?: string, days?: number) {
    if (!code) return "Monthly";
    switch (code.toUpperCase()) {
      case "DAILY":
        return "Daily";
      case "WEEKLY":
        return "Weekly";
      case "MONTHLY":
        return "Monthly";
      case "CUSTOM":
        return days ? `Every ${days} days` : "Custom interval";
      default:
        return code;
    }
  }

  async function saveContributionSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const invalid = formErrors(form);
    setErrors(invalid);
    if (Object.keys(invalid).length) return;

    const data = new FormData(form);
    const contributionAmount = String(data.get("contributionAmount") ?? "").trim();
    const frequencyCode = editFrequency;
    const intervalVal = data.get("frequencyIntervalDays");
    const frequencyIntervalDays = editFrequency === "CUSTOM" && intervalVal ? Number(intervalVal) : undefined;

    setPending(true);
    setDialogError("");
    try {
      await equbRequest(
        `${path}/contributions/settings`,
        {
          contributionAmount,
          frequencyCode,
          frequencyIntervalDays,
        },
        "PUT"
      );
      setEditModalOpen(false);
      setSuccess("Contribution settings updated successfully.");
      await load();
    } catch (e) {
      setDialogError(e instanceof Error ? e.message : "Failed to update contribution settings.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="ui-stack" aria-busy={pending}>
      {error && (
        <Notice tone="error">
          {error} <Button variant="ghost" disabled={pending} onClick={() => void load()}>Try again</Button>
        </Notice>
      )}
      {success && <Notice tone="success" onDismiss={() => setSuccess("")}>{success}</Notice>}

      {!activity ? (
        !error && <LoadingState label="Loading contribution activity..." />
      ) : (
        <>
          {/* Main Contribution Card - No subtitle */}
          <SectionCard
            title="Contribution"
            actions={
              <Button
                variant="secondary"
                disabled={pending}
                onClick={() => {
                  setEditFrequency(activity.frequencyCode || "MONTHLY");
                  setDialogError("");
                  setErrors({});
                  setEditModalOpen(true);
                }}
              >
                Edit settings
              </Button>
            }
          >
            <div className="ui-summary" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
              <SummaryMetric
                label="Contribution per period"
                value={amount(activity.contributionAmount, activity.currency)}
                hint="Editable setting"
              />
              <SummaryMetric
                label="Contribution frequency"
                value={formatFrequency(activity.frequencyCode, activity.frequencyIntervalDays)}
                hint="Editable setting"
              />
              <SummaryMetric
                label="Estimated completion"
                value={`${activity.remainingParticipants} remaining rounds`}
                hint={`Expected end date: ${activity.expectedEndDate ? formatDate(activity.expectedEndDate) : "Not scheduled"}`}
              />
              <SummaryMetric
                label="Expected contributions"
                value={amount(activity.overallExpectedAmount, activity.currency)}
                hint="Cycle total expected"
              />
              <SummaryMetric
                label="Outstanding amount"
                value={amount(activity.overallOutstandingAmount, activity.currency)}
                hint="Remaining unpaid balance"
              />
              <SummaryMetric
                label="Missed contributions"
                value={activity.overallMissedCount}
                hint="Overdue unrecorded contributions"
              />
            </div>
          </SectionCard>

          {/* Applicable Penalties and Adjustments - No subtitle */}
          <SectionCard title="Applicable penalties and adjustments">
            <dl className="ui-config-grid">
              <div>
                <dt>Configured penalty rules</dt>
                <dd>{activity.penaltyRules || "No late contribution penalties configured for this cycle."}</dd>
              </div>
              <div>
                <dt>Missed contribution policy</dt>
                <dd>{activity.missedContributionRules || "Default grace period and follow-up policy applies."}</dd>
              </div>
            </dl>
          </SectionCard>

          {/* Contribution Periods Table - No subtitle */}
          <SectionCard title="Contribution periods">
            {activity.periods.length > 0 ? (
              <DataTable caption="Contribution rounds and collections schedule">
                <thead>
                  <tr>
                    <th scope="col">Round</th>
                    <th scope="col">Due date</th>
                    <th scope="col">Expected</th>
                    <th scope="col">Recorded</th>
                    <th scope="col">Outstanding</th>
                    <th scope="col">Missed</th>
                    <th scope="col">Status</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {activity.periods.map((period) => (
                    <tr
                      key={period.sessionNo}
                      onClick={() => setDetailPeriod(period)}
                      style={{ cursor: "pointer" }}
                    >
                      <td>
                        <strong>Round {period.sessionNo}</strong>
                      </td>
                      <td>{period.dueDate ? formatDate(period.dueDate) : `Session ${period.sessionNo}`}</td>
                      <td>{amount(period.expectedAmount, activity.currency)}</td>
                      <td>{amount(period.collectedAmount, activity.currency)}</td>
                      <td>{amount(period.outstandingAmount, activity.currency)}</td>
                      <td>{period.missedCount > 0 ? <span style={{ color: "var(--ui-error, #dc2626)", fontWeight: 600 }}>{period.missedCount}</span> : "0"}</td>
                      <td>
                        <StatusBadge status={period.status} />
                      </td>
                      <td>
                        <div className="ui-actions" onClick={(e) => e.stopPropagation()}>
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => setDetailPeriod(period)}
                          >
                            View details
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            ) : (
              <EmptyState title="No contribution periods">
                Contribution schedule periods will be populated upon cycle activation.
              </EmptyState>
            )}
          </SectionCard>

          {/* Round Details Dialog - Professional modal with no subtitle */}
          {detailPeriod && (
            <Dialog
              title={`Round ${detailPeriod.sessionNo} details`}
              onClose={() => setDetailPeriod(undefined)}
            >
              <dl className="ui-config-grid">
                <div>
                  <dt>Round / Session</dt>
                  <dd>Round {detailPeriod.sessionNo}</dd>
                </div>
                <div>
                  <dt>Due date</dt>
                  <dd>{detailPeriod.dueDate ? formatDate(detailPeriod.dueDate) : `Session ${detailPeriod.sessionNo}`}</dd>
                </div>
                <div>
                  <dt>Status</dt>
                  <dd><StatusBadge status={detailPeriod.status} /></dd>
                </div>
                <div>
                  <dt>Expected amount</dt>
                  <dd>{amount(detailPeriod.expectedAmount, activity.currency)}</dd>
                </div>
                <div>
                  <dt>Recorded collections</dt>
                  <dd>{amount(detailPeriod.collectedAmount, activity.currency)}</dd>
                </div>
                <div>
                  <dt>Outstanding amount</dt>
                  <dd>{amount(detailPeriod.outstandingAmount, activity.currency)}</dd>
                </div>
                <div>
                  <dt>Missed contributions</dt>
                  <dd>{detailPeriod.missedCount}</dd>
                </div>
                <div>
                  <dt>Participating positions</dt>
                  <dd>{detailPeriod.participantsCount}</dd>
                </div>
              </dl>
              <div className="ui-dialog-footer" style={{ marginTop: "1.5rem" }}>
                <Button variant="secondary" onClick={() => setDetailPeriod(undefined)}>
                  Close
                </Button>
              </div>
            </Dialog>
          )}

          {/* Edit Contribution Settings Dialog - No subtitle */}
          {editModalOpen && (
            <Dialog
              title="Edit contribution settings"
              busy={pending}
              onClose={() => setEditModalOpen(false)}
            >
              {dialogError && <Notice tone="error">{dialogError}</Notice>}
              <form noValidate onSubmit={saveContributionSettings}>
                <Field
                  id="edit-contribution-amount"
                  label="Contribution per period (ETB)"
                  error={errors["contributionAmount"]}
                >
                  <Input
                    name="contributionAmount"
                    type="number"
                    step="0.01"
                    min={0.01}
                    max={1000000000}
                    defaultValue={activity.contributionAmount}
                    required
                    disabled={pending}
                    autoFocus
                  />
                </Field>

                <Field
                  id="edit-frequency-code"
                  label="Contribution frequency"
                  error={errors["frequencyCode"]}
                >
                  <Select
                    name="frequencyCode"
                    value={editFrequency}
                    disabled={pending}
                    onChange={(e) => setEditFrequency(e.target.value)}
                  >
                    <option value="DAILY">Daily</option>
                    <option value="WEEKLY">Weekly</option>
                    <option value="MONTHLY">Monthly</option>
                    <option value="CUSTOM">Custom interval</option>
                  </Select>
                </Field>

                {editFrequency === "CUSTOM" && (
                  <Field
                    id="edit-frequency-interval"
                    label="Interval in days"
                    hint="Number of days between contribution periods."
                    error={errors["frequencyIntervalDays"]}
                  >
                    <Input
                      name="frequencyIntervalDays"
                      type="number"
                      min={1}
                      max={365}
                      defaultValue={activity.frequencyIntervalDays ?? 7}
                      required
                      disabled={pending}
                    />
                  </Field>
                )}

                <div className="ui-dialog-footer" style={{ marginTop: "1.5rem" }}>
                  <Button variant="secondary" disabled={pending} onClick={() => setEditModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button disabled={pending}>{pending ? "Saving..." : "Save settings"}</Button>
                </div>
              </form>
            </Dialog>
          )}
        </>
      )}
    </div>
  );
}
