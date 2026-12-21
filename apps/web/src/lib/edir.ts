import { readTenantContext } from "./workspace.ts";
import { getApiOrigin } from "./api-origin.ts";

export type Operation =
  | "establish"
  | "configure"
  | "members"
  | "member"
  | "memberForUpdate"
  | "lookup"
  | "person"
  | "memberPerson"
  | "register"
  | "memberImport"
  | "updateMember"
  | "deleteMember"
  | "deactivateMember"
  | "activateMember"
  | "family"
  | "familyRequests"
  | "familyRequestDecision"
  | "familyDetail"
  | "familyCreate"
  | "familyStatus"
  | "householdHeadStatus"
  | "householdHeadSuccession"
  | "householdSuccessorPhone"
  | "familyEnd"
  | "bylaws"
  | "bylawDetail"
  | "bylawCreate"
  | "bylawDraft"
  | "bylawAdopt"
  | "customSettings"
  | "customSettingHistory"
  | "customSettingCreate"
  | "customSettingUpdate"
  | "customSettingDelete"
  | "customSettingImport"
  | "contributions"
  | "financialRegister"
  | "financialEntry"
  | "financialAmountSettings"
  | "saveFinancialAmountSettings"
  | "deleteFinancialCustomAmount"
  | "configureContributionSchedule"
  | "generateNextContribution"
  | "advanceContributionPayment"
  | "createObligation"
  | "addObligationMembers"
  | "removeObligationMember"
  | "recordContribution"
  | "reviewPaymentRequest"
  | "meetings"
  | "scheduleMeeting"
  | "meetingAttendance"
  | "closeMeeting"
  | "addMeetingMembers"
  | "governance"
  | "governanceDecision"
  | "governanceCommittee"
  | "governanceOfficeHolder"
  | "governanceEndOfficeHolder"
  | "benefits"
  | "benefitMembers"
  | "reportDeathEvent"
  | "benefitSupport"
  | "benefitAssistance"
  | "benefitDecision"
  | "reviewDeathReport"
  | "benefitFulfillment";
/** The phone number already belongs to another person record (the screen asks "same person?"). */
export type PhoneOwnerConflict = { personId: string; personName: string; hasSignIn: boolean };
export type ActionResult<T = unknown> =
  | { ok: true; value: T }
  | { ok: false; message: string; phoneOwner?: PhoneOwnerConflict };
// Used by server actions only. Route IDs are requests; the API supplies authority.
export async function requestEdir(
  cookie: string,
  tenant: string,
  operation: Operation,
  workspace: string,
  input: unknown,
): Promise<ActionResult> {
  let phase = "tenant authorization";
  try {
    const context = await readTenantContext(cookie, tenant, "EDIR", undefined, 10_000);
    if (context.kind !== "ok")
      return {
        ok: false,
        message:
          "Your session or EDIR access is unavailable. Sign in again or choose an available organization and product.",
      };
    const prefix = `/api/edir/tenants/${encodeURIComponent(tenant)}/workspaces`;
    const person = `/api/platform/tenants/${encodeURIComponent(tenant)}/persons`;
    const personScope = `?workspaceId=${encodeURIComponent(workspace)}`;
    const familyInput = input as {
      membershipId?: string;
      relationshipId?: string;
      requestId?: string;
      after?: string;
      body?: unknown;
    } | null;
    const memberInput = input as { membershipId?: string; body?: unknown } | null;
    const bylawInput = input as {
      bylawVersionId?: string;
      before?: string;
      body?: unknown;
    } | null;
    const settingInput = input as { settingId?: string; body?: unknown } | null;
    const paymentRequestInput = input as { requestId?: string; body?: unknown } | null;
    const governanceInput = input as { meetingId?: string; assignmentId?: string; body?: unknown } | null;
    const benefitInput = input as { caseId?: string; eventId?: string; body?: unknown } | null;
    const benefitMemberQuery = input as { q?: string; page?: number } | null;
    const financialRegisterInput = input as { direction?: "income" | "expenses" } | null;
    const financialCustomAmountInput = input as { group?: string; id?: string } | null;
    const obligationBatchInput = input as { batchId?: string; body?: unknown } | null;
    const obligationRemoveInput = input as { obligationId?: string } | null;
    const bylaws = `${prefix}/${encodeURIComponent(workspace)}/bylaws`;
    const settings = `${prefix}/${encodeURIComponent(workspace)}/custom-settings`;
    const meetings = `${prefix}/${encodeURIComponent(workspace)}/meetings`;
    const governance = `${prefix}/${encodeURIComponent(workspace)}/governance`;
    const family = `${prefix}/${encodeURIComponent(workspace)}/memberships/${encodeURIComponent(familyInput?.membershipId ?? "")}/family`;
    const routes: Record<Operation, { path: string; method: string }> = {
      contributions: { path: `${prefix}/${encodeURIComponent(workspace)}/contributions`, method: "GET" },
      financialRegister: { path: `${prefix}/${encodeURIComponent(workspace)}/financial-register/${financialRegisterInput?.direction === "expenses" ? "expenses" : "income"}`, method: "GET" },
      financialEntry: { path: `${prefix}/${encodeURIComponent(workspace)}/financial-register`, method: "POST" },
      financialAmountSettings: { path: `${prefix}/${encodeURIComponent(workspace)}/financial-amount-settings`, method: "GET" },
      saveFinancialAmountSettings: { path: `${prefix}/${encodeURIComponent(workspace)}/financial-amount-settings`, method: "PATCH" },
      deleteFinancialCustomAmount: { path: `${prefix}/${encodeURIComponent(workspace)}/financial-amount-settings/custom/${encodeURIComponent(financialCustomAmountInput?.group ?? "")}/${encodeURIComponent(financialCustomAmountInput?.id ?? "")}`, method: "DELETE" },
      configureContributionSchedule: { path: `${prefix}/${encodeURIComponent(workspace)}/contribution-schedule`, method: "POST" },
      generateNextContribution: { path: `${prefix}/${encodeURIComponent(workspace)}/contributions/generate-next`, method: "POST" },
      advanceContributionPayment: { path: `${prefix}/${encodeURIComponent(workspace)}/contributions/advance-payments`, method: "POST" },
      createObligation: { path: `${prefix}/${encodeURIComponent(workspace)}/obligations`, method: "POST" },
      addObligationMembers: { path: `${prefix}/${encodeURIComponent(workspace)}/obligation-batches/${encodeURIComponent(obligationBatchInput?.batchId ?? "")}/members`, method: "POST" },
      removeObligationMember: { path: `${prefix}/${encodeURIComponent(workspace)}/obligations/${encodeURIComponent(obligationRemoveInput?.obligationId ?? "")}`, method: "DELETE" },
      recordContribution: { path: `${prefix}/${encodeURIComponent(workspace)}/contributions/payments`, method: "POST" },
      reviewPaymentRequest: { path: `${prefix}/${encodeURIComponent(workspace)}/payment-requests/${encodeURIComponent(paymentRequestInput?.requestId ?? "")}`, method: "PATCH" },
      meetings: { path: meetings, method: "GET" },
      scheduleMeeting: { path: meetings, method: "POST" },
      meetingAttendance: { path: `${meetings}/${encodeURIComponent(governanceInput?.meetingId ?? "")}/attendance`, method: "POST" },
      closeMeeting: { path: `${meetings}/${encodeURIComponent(governanceInput?.meetingId ?? "")}/close`, method: "PATCH" },
      addMeetingMembers: { path: `${meetings}/${encodeURIComponent(governanceInput?.meetingId ?? "")}/members`, method: "POST" },
      governance: { path: governance, method: "GET" },
      governanceDecision: { path: `${governance}/decisions`, method: "POST" },
      governanceCommittee: { path: `${governance}/committees`, method: "POST" },
      governanceOfficeHolder: { path: `${governance}/office-holders`, method: "POST" },
      governanceEndOfficeHolder: { path: `${governance}/office-holders/${encodeURIComponent(governanceInput?.assignmentId ?? "")}/end`, method: "PATCH" },
      benefits: { path: `${prefix}/${encodeURIComponent(workspace)}/benefits`, method: "GET" },
      benefitMembers: { path: `${prefix}/${encodeURIComponent(workspace)}/benefit-members?q=${encodeURIComponent(benefitMemberQuery?.q ?? "")}&page=${encodeURIComponent(String(benefitMemberQuery?.page ?? 1))}`, method: "GET" },
      reportDeathEvent: { path: `${prefix}/${encodeURIComponent(workspace)}/death-events`, method: "POST" },
      benefitSupport: { path: `${prefix}/${encodeURIComponent(workspace)}/death-events/${encodeURIComponent(benefitInput?.eventId ?? "")}/support`, method: "POST" },
      benefitAssistance: { path: `${prefix}/${encodeURIComponent(workspace)}/death-events/${encodeURIComponent(benefitInput?.eventId ?? "")}/assistance`, method: "POST" },
      reviewDeathReport: { path: `${prefix}/${encodeURIComponent(workspace)}/death-events/${encodeURIComponent(benefitInput?.eventId ?? "")}/review`, method: "PATCH" },
      benefitDecision: { path: `${prefix}/${encodeURIComponent(workspace)}/benefit-cases/${encodeURIComponent(benefitInput?.caseId ?? "")}/decision`, method: "PATCH" },
      benefitFulfillment: { path: `${prefix}/${encodeURIComponent(workspace)}/benefit-cases/${encodeURIComponent(benefitInput?.caseId ?? "")}/fulfillments`, method: "POST" },
      customSettings: { path: settings, method: "GET" },
      customSettingHistory: { path: `${settings}/${encodeURIComponent(settingInput?.settingId ?? "")}/versions`, method: "GET" },
      customSettingCreate: { path: settings, method: "POST" },
      customSettingUpdate: { path: `${settings}/${encodeURIComponent(settingInput?.settingId ?? "")}`, method: "PATCH" },
      customSettingDelete: { path: `${settings}/${encodeURIComponent(settingInput?.settingId ?? "")}`, method: "DELETE" },
      customSettingImport: { path: `${settings}/import`, method: "POST" },
      bylaws: {
        path: `${bylaws}?limit=20${bylawInput?.before ? `&before=${encodeURIComponent(bylawInput.before)}` : ""}`,
        method: "GET",
      },
      bylawDetail: {
        path: `${bylaws}/${encodeURIComponent(bylawInput?.bylawVersionId ?? "")}`,
        method: "GET",
      },
      bylawCreate: { path: bylaws, method: "POST" },
      bylawDraft: {
        path: `${bylaws}/${encodeURIComponent(bylawInput?.bylawVersionId ?? "")}/draft`,
        method: "POST",
      },
      bylawAdopt: {
        path: `${bylaws}/${encodeURIComponent(bylawInput?.bylawVersionId ?? "")}/adopt`,
        method: "POST",
      },
      establish: { path: prefix, method: "POST" },
      configure: {
        path: `${prefix}/${encodeURIComponent(workspace)}/rules`,
        method: "POST",
      },
      members: {
        path: `${prefix}/${encodeURIComponent(workspace)}/memberships?limit=20`,
        method: "GET",
      },
      member: {
        path: `${prefix}/${encodeURIComponent(workspace)}/memberships/${encodeURIComponent(String((input as { membershipId?: string } | null)?.membershipId ?? ""))}`,
        method: "GET",
      },
      memberForUpdate: {
        path: `${prefix}/${encodeURIComponent(workspace)}/memberships/${encodeURIComponent(String((input as { membershipId?: string } | null)?.membershipId ?? ""))}/edit`,
        method: "GET",
      },
      lookup: { path: `${person}/lookup${personScope}`, method: "POST" },
      person: { path: `${person}${personScope}`, method: "POST" },
      memberPerson: { path: `${person}/edir-member${personScope}`, method: "POST" },
      register: {
        path: `${prefix}/${encodeURIComponent(workspace)}/memberships`,
        method: "POST",
      },
      memberImport: {
        path: `${prefix}/${encodeURIComponent(workspace)}/memberships/import`,
        method: "POST",
      },
      updateMember: {
        path: `${prefix}/${encodeURIComponent(workspace)}/memberships/${encodeURIComponent(String((input as { membershipId?: string } | null)?.membershipId ?? ""))}`,
        method: "PATCH",
      },
      deleteMember: {
        path: `${prefix}/${encodeURIComponent(workspace)}/memberships/${encodeURIComponent(String((input as { membershipId?: string } | null)?.membershipId ?? ""))}/permanent`,
        method: "DELETE",
      },
      deactivateMember: {
        path: `${prefix}/${encodeURIComponent(workspace)}/memberships/${encodeURIComponent(String((input as { membershipId?: string } | null)?.membershipId ?? ""))}`,
        method: "DELETE",
      },
      activateMember: {
        path: `${prefix}/${encodeURIComponent(workspace)}/memberships/${encodeURIComponent(String((input as { membershipId?: string } | null)?.membershipId ?? ""))}/activate`,
        method: "POST",
      },
      family: {
        path: `${family}?limit=20${familyInput?.after ? `&after=${encodeURIComponent(familyInput.after)}` : ""}`,
        method: "GET",
      },
      familyRequests: {
        path: `${prefix}/${encodeURIComponent(workspace)}/memberships/${encodeURIComponent(familyInput?.membershipId ?? "")}/family-requests`,
        method: "GET",
      },
      familyRequestDecision: {
        path: `${prefix}/${encodeURIComponent(workspace)}/memberships/${encodeURIComponent(familyInput?.membershipId ?? "")}/family-requests/${encodeURIComponent(familyInput?.requestId ?? "")}`,
        method: "PATCH",
      },
      familyDetail: {
        path: `${family}/${encodeURIComponent(familyInput?.relationshipId ?? "")}`,
        method: "GET",
      },
      familyCreate: { path: family, method: "POST" },
      familyStatus: {
        path: `${family}/${encodeURIComponent(familyInput?.relationshipId ?? "")}/status`,
        method: "PATCH",
      },
      householdHeadStatus: {
        path: `${prefix}/${encodeURIComponent(workspace)}/memberships/${encodeURIComponent(familyInput?.membershipId ?? "")}/household-head/status`,
        method: "PATCH",
      },
      householdHeadSuccession: {
        path: `${prefix}/${encodeURIComponent(workspace)}/memberships/${encodeURIComponent(familyInput?.membershipId ?? "")}/household-head/successor`,
        method: "POST",
      },
      householdSuccessorPhone: {
        path: `${prefix}/${encodeURIComponent(workspace)}/memberships/${encodeURIComponent(familyInput?.membershipId ?? "")}/household-head/successor/phone`,
        method: "PATCH",
      },
      familyEnd: {
        path: `${family}/${encodeURIComponent(familyInput?.relationshipId ?? "")}/end`,
        method: "POST",
      },
    };
    if (!Object.hasOwn(routes, operation))
      return { ok: false, message: "Invalid operation." };
    const route = routes[operation];
    phase = operation === "memberPerson" ? "member details creation" : `${operation} API request`;
    const response = await fetch(
      `${getApiOrigin()}${route.path}`,
      {
        method: route.method,
        headers: { cookie, "content-type": "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(operation === "memberImport" ? 120_000 : 30_000),
        ...(route.method === "POST" || route.method === "PATCH" || route.method === "DELETE"
          ? {
              body: JSON.stringify(
                operation.startsWith("bylaw")
                  ? bylawInput?.body
                  : operation.startsWith("customSetting")
                    ? operation === "customSettingCreate" || operation === "customSettingImport" ? input : settingInput?.body
                  : operation === "reviewPaymentRequest"
                    ? paymentRequestInput?.body
                  : operation === "scheduleMeeting"
                    ? input
                  : ["meetingAttendance", "closeMeeting", "addMeetingMembers", "governanceDecision", "governanceCommittee", "governanceOfficeHolder", "governanceEndOfficeHolder"].includes(operation)
                    ? governanceInput?.body
                  : ["reportDeathEvent", "benefitSupport", "benefitAssistance", "benefitDecision", "benefitFulfillment", "reviewDeathReport"].includes(operation)
                    ? operation === "reportDeathEvent" ? input : benefitInput?.body
                  : operation === "familyCreate" || operation === "familyStatus" || operation === "householdHeadStatus" || operation === "householdHeadSuccession" || operation === "householdSuccessorPhone" || operation === "familyEnd" || operation === "familyRequestDecision"
                    ? familyInput?.body
                    : operation === "updateMember"
                      ? memberInput?.body
                      : operation === "addObligationMembers"
                        ? obligationBatchInput?.body
                      : input,
              ),
            }
          : {}),
      },
    );
    if (response.ok) return { ok: true, value: await response.json() };
    const responseBody = await response.json().catch(() => null) as { message?: unknown; code?: unknown; personId?: unknown; personName?: unknown; hasSignIn?: unknown } | null;
    const phoneOwner: PhoneOwnerConflict | undefined = response.status === 409 && responseBody?.code === "PHONE_BELONGS_TO_PERSON" && typeof responseBody.personId === "string"
      ? { personId: responseBody.personId, personName: typeof responseBody.personName === "string" ? responseBody.personName : "", hasSignIn: responseBody.hasSignIn === true }
      : undefined;
    const validationMessage = typeof responseBody?.message === "string" && responseBody.message !== "Bad Request"
      ? responseBody.message
      : undefined;
    const conflict = ["configureContributionSchedule", "generateNextContribution", "createObligation", "recordContribution", "reviewPaymentRequest", "financialEntry", "memberImport"].includes(operation) && validationMessage
      ? validationMessage
      : operation.startsWith("customSetting") && validationMessage
      ? validationMessage
      : (operation.startsWith("family") || operation === "householdHeadStatus" || operation === "householdHeadSuccession" || operation === "householdSuccessorPhone") && validationMessage
      ? validationMessage
      : operation.startsWith("family") || operation === "householdHeadStatus" || operation === "householdHeadSuccession" || operation === "householdSuccessorPhone"
      ? "This relationship may overlap an existing period, have already ended, or be unavailable for this member. Refresh and check the family register."
      : operation === "establish"
        ? "Your organization's Edir workspace capacity is full. Refresh to use an existing Edir or contact your administrator."
        : operation === "updateMember"
          ? "A person with this identifier is already recorded in your organization. Check the member's identifier and try again."
        : operation === "memberPerson"
          ? "This identifier is already attached to a person with different details. Check the identifier or ask your administrator to review the existing record."
        : operation === "person"
          ? "A person with this identifier is already recorded. Search existing people before creating another."
          : operation === "register"
            ? "This person may already have a membership in this Edir. Check the register and confirm registration is open."
            : validationMessage ?? "This Edir is already configured or is no longer in setup. Refresh to see its current status.";
    const message =
      response.status === 401
        ? "Your session has ended. Sign in again."
        : response.status === 403
          ? "You don't have access to this action. Contact your organization administrator."
          : response.status === 404
            ? operation === "memberPerson"
              ? "The member creation endpoint is not available in the running API. Restart the API server and try again."
              : operation === "closeMeeting"
                ? "The close meeting endpoint is not available in the running API. Restart the API server and try again."
              : operation === "familyStatus"
                ? "Family status updates are not available in the running API. Restart the API server and try again."
              : operation === "householdHeadStatus"
                ? "Household head status updates are not available in the running API. Restart the API server and try again."
              : operation === "householdHeadSuccession"
                ? "Household succession is not available in the running API. Restart the API server and try again."
              : operation === "register"
                ? validationMessage &&
                  validationMessage !== "Not Found" &&
                  !/^Cannot (GET|POST|PATCH|DELETE)\b/i.test(validationMessage)
                  ? validationMessage
                  : "Member registration is unavailable in the running API. Restart the API server and try again."
                : "The requested record is unavailable."
            : response.status === 400
              ? operation.startsWith("customSetting") && validationMessage
                ? validationMessage
                : operation === "memberImport" && validationMessage
                  ? validationMessage
                : (operation.startsWith("family") || operation === "householdHeadStatus" || operation === "householdHeadSuccession" || operation === "householdSuccessorPhone") && validationMessage
                  ? validationMessage
                : ["configureContributionSchedule", "generateNextContribution", "createObligation", "recordContribution", "reviewPaymentRequest", "financialEntry"].includes(operation) && validationMessage
                  ? validationMessage
                : operation === "establish" && validationMessage
                ? validationMessage
                : ["updateMember", "deleteMember", "deactivateMember", "activateMember"].includes(operation) && validationMessage
                  ? validationMessage
                : (operation === "scheduleMeeting" || operation === "addMeetingMembers") && validationMessage
                  ? validationMessage
                : "Check the required fields and dates."
              : response.status === 409
                ? operation.startsWith("bylaw")
                  ? "A draft already exists, this version has changed or is adopted, or the amendment date conflicts. Reload the recorded versions before continuing."
                  : operation === "reportDeathEvent" && validationMessage
                    ? validationMessage
                : ["updateMember", "deleteMember", "deactivateMember", "activateMember"].includes(operation) && validationMessage
                  ? validationMessage
                : (operation === "closeMeeting" || operation === "addMeetingMembers" || operation === "removeObligationMember") && validationMessage
                    ? validationMessage
                  : operation === "register" && validationMessage
                    ? validationMessage
                  : (operation.startsWith("family") || operation === "householdHeadSuccession") && validationMessage
                    ? validationMessage
                  : conflict
                : "The service is unavailable. Please try again.";
    return { ok: false, message, ...(phoneOwner ? { phoneOwner } : {}) };
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      return {
        ok: false,
        message: phase === "tenant authorization"
          ? "EDIR tenant authorization did not respond within 10 seconds. Check the API and PostgreSQL, then try again."
          : `${phase} did not respond within 30 seconds. Check the API and PostgreSQL, then try again.`,
      };
    }
    return {
      ok: false,
      message: "The service is unavailable. Please try again.",
    };
  }
}
