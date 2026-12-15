/**
 * Approving a plan request used to write two audit entries with the same action:
 * one for the plan assignment and one for the request. Audit entries are never
 * deleted, so the request copy is left out when the logs are shown.
 * New approvals write a single entry.
 */
type AuditRow = { action: string; resourceType: string | null; actorUserId: string | null; occurredAt: Date };

const DUPLICATED_APPROVAL = /_SUBSCRIPTION_PLAN_REQUEST_APPROVED$/;

export function withoutDuplicateApprovals<T extends AuditRow>(events: T[]) {
  const assignments = events.filter((event) => event.resourceType === "SUBSCRIPTION_ASSIGNMENT" && DUPLICATED_APPROVAL.test(event.action));
  if (!assignments.length) return events;
  return events.filter((event) => !(
    event.resourceType === "SUBSCRIPTION_PLAN_REQUEST"
    && DUPLICATED_APPROVAL.test(event.action)
    && assignments.some((assignment) => assignment.action === event.action
      && assignment.actorUserId === event.actorUserId
      && Math.abs(assignment.occurredAt.getTime() - event.occurredAt.getTime()) < 5000)
  ));
}

/** Plan, renewal and capacity requests are reviewed only by platform administrators. */
export function isPlatformReviewOfRequest(event: { action: string; resourceType: string | null }) {
  return event.resourceType === "SUBSCRIPTION_PLAN_REQUEST" && /_REQUEST_(APPROVED|REJECTED)$/.test(event.action);
}
