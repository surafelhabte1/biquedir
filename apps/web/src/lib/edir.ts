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
  | "updateMember"
  | "family"
  | "familyDetail"
  | "familyCreate"
  | "familyStatus"
  | "familyEnd"
  | "bylaws"
  | "bylawDetail"
  | "bylawCreate"
  | "bylawDraft"
  | "bylawAdopt";
export type ActionResult<T = unknown> =
  | { ok: true; value: T }
  | { ok: false; message: string };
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
    const context = await readTenantContext(cookie, tenant, "EDIR", 10_000);
    if (context.kind !== "ok")
      return {
        ok: false,
        message:
          "Your session or EDIR access is unavailable. Sign in again or choose an available organization and product.",
      };
    const prefix = `/api/edir/tenants/${encodeURIComponent(tenant)}/workspaces`;
    const person = `/api/platform/tenants/${encodeURIComponent(tenant)}/persons`;
    const familyInput = input as {
      membershipId?: string;
      relationshipId?: string;
      after?: string;
      body?: unknown;
    } | null;
    const memberInput = input as { membershipId?: string; body?: unknown } | null;
    const bylawInput = input as {
      bylawVersionId?: string;
      before?: string;
      body?: unknown;
    } | null;
    const bylaws = `${prefix}/${encodeURIComponent(workspace)}/bylaws`;
    const family = `${prefix}/${encodeURIComponent(workspace)}/memberships/${encodeURIComponent(familyInput?.membershipId ?? "")}/family`;
    const routes: Record<Operation, { path: string; method: string }> = {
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
      lookup: { path: `${person}/lookup`, method: "POST" },
      person: { path: person, method: "POST" },
      memberPerson: { path: `${person}/edir-member`, method: "POST" },
      register: {
        path: `${prefix}/${encodeURIComponent(workspace)}/memberships`,
        method: "POST",
      },
      updateMember: {
        path: `${prefix}/${encodeURIComponent(workspace)}/memberships/${encodeURIComponent(String((input as { membershipId?: string } | null)?.membershipId ?? ""))}`,
        method: "PATCH",
      },
      family: {
        path: `${family}?limit=20${familyInput?.after ? `&after=${encodeURIComponent(familyInput.after)}` : ""}`,
        method: "GET",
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
        signal: AbortSignal.timeout(30_000),
        ...(route.method === "POST" || route.method === "PATCH"
          ? {
              body: JSON.stringify(
                operation.startsWith("bylaw")
                  ? bylawInput?.body
                  : operation === "familyCreate" || operation === "familyStatus" || operation === "familyEnd"
                    ? familyInput?.body
                    : operation === "updateMember"
                      ? memberInput?.body
                      : input,
              ),
            }
          : {}),
      },
    );
    if (response.ok) return { ok: true, value: await response.json() };
    const responseBody = await response.json().catch(() => null) as { message?: unknown } | null;
    const validationMessage = typeof responseBody?.message === "string" && responseBody.message !== "Bad Request"
      ? responseBody.message
      : undefined;
    const conflict = operation.startsWith("family")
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
            : "This Edir is already configured or is no longer in setup. Refresh to see its current status.";
    const message =
      response.status === 401
        ? "Your session has ended. Sign in again."
        : response.status === 403
          ? "You don't have access to this action. Contact your organization administrator."
          : response.status === 404
            ? operation === "memberPerson"
              ? "The member creation endpoint is not available in the running API. Restart the API server and try again."
              : operation === "familyStatus"
                ? "Family status updates are not available in the running API. Restart the API server and try again."
              : operation === "register"
                ? "The member details could not be found in this organization. Refresh and try again."
                : "The requested record is unavailable."
            : response.status === 400
              ? operation === "establish" && validationMessage
                ? validationMessage
                : operation === "updateMember" && validationMessage
                  ? validationMessage
                : "Check the required fields and dates."
              : response.status === 409
                ? operation.startsWith("bylaw")
                  ? "A draft already exists, this version has changed or is adopted, or the amendment date conflicts. Reload the recorded versions before continuing."
                  : operation === "register" && validationMessage
                    ? validationMessage
                  : operation.startsWith("family") && validationMessage
                    ? validationMessage
                  : conflict
                : "The service is unavailable. Please try again.";
    return { ok: false, message };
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
