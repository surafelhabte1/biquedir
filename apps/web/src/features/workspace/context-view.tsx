import { headers } from "next/headers";
import { SignOutButton } from "../auth/sign-out-button";
import type { WorkspaceResolution } from "../../../../../packages/contracts/src/platform/workspace-resolution.ts";
import type { MembershipRole } from "../../../../../packages/contracts/src/edir/index.ts";
import { availableProductTypes, organizationsPath, productPath, readCurrentEqubCycle, readCurrentProfile, readMemberPortalDashboard, readTenantContext, readWorkspaceResolution, tenantsForProduct, workspaceLandingPath, workspaceSwitchTarget } from "../../lib/workspace";
import { PublicFrame } from "../shell/public-frame";
import { ApplicationShell } from "../shell/application-shell";
import { edirNavigation } from "../edir/navigation";
import { equbNavigation } from "../equb/navigation";
import { platformNavigation } from "../platform/navigation";
import { EqubWorkspaceView } from "../equb/equb-workspace";
import type { EqubView } from "../equb/presentation";
import { SectionCard } from "../../components/ui";
import { memberNavigation } from "./member-navigation";

export function AccessDenied({ message }: { message?: string } = {}) {
  return <PublicFrame><section className="card"><h1>Access unavailable</h1><p className="intro">{message ?? "You don't have access to this organization or product."}</p><a className="ui-button ui-button--primary" href="/welcome">Return to your available destinations</a><div className="destination-account"><SignOutButton /></div></section></PublicFrame>;
}

export function ServiceUnavailable({ message }: { message?: string } = {}) {
  return (
    <PublicFrame>
      <section className="card">
        <h1>Service unavailable</h1>
        <p className="intro" role="alert">
          {message ?? "The backend API service is currently unreachable. Please ensure the API server is running on port 3002 (pnpm dev:api)."}
        </p>
        <div style={{ marginTop: "1.5rem" }}>
          <a className="ui-button ui-button--primary" href="" style={{ textDecoration: "none" }}>
            Retry connection
          </a>
        </div>
      </section>
    </PublicFrame>
  );
}

export async function ContextLanding({ title, tenantName, tenantId, children, workspaceId, cycleId, cycleLabel, cycleStatus, equbView, audience, tenantRole, membershipRole, pageTitle, memberUserId, hideCycleId }: { title: "EDIR" | "EQUB" | "Platform Administration"; tenantName?: string; tenantId?: string; children?: React.ReactNode; workspaceId?: string; cycleId?: string; cycleLabel?: string; cycleStatus?: "active" | "finished"; equbView?: EqubView; audience?: "ADMIN" | "MEMBER"; tenantRole?: string; membershipRole?: MembershipRole; pageTitle?: string; memberUserId?: string; hideCycleId?: string }) {
  const equbResolvedView: EqubView = equbView ?? "cycles";
  const displayedRole = membershipRole ?? tenantRole;
  const roleLabel = displayedRole === "CHAIRPERSON" ? "Chairperson" : displayedRole === "SECRETARY" ? "Secretary" : displayedRole === "COLLECTOR" ? "Collector" : "Member";
  const profileRole = title === "Platform Administration" ? "Platform Administrator" : roleLabel;
  const cookie = (await headers()).get("cookie") ?? "";
  const [profile, memberDashboard, resolution] = await Promise.all([
    readCurrentProfile(cookie),
    audience === "MEMBER" && tenantId && title !== "Platform Administration"
      ? readMemberPortalDashboard(cookie, tenantId, title)
      : Promise.resolve(null),
    title !== "Platform Administration"
      ? readWorkspaceResolution(cookie)
      : Promise.resolve(null),
  ]);
  // Resolve a workspace + current cycle for EQUB so cycle-scoped links (e.g. Draw) are present
  // on every page — including member portal pages that carry neither in the URL. This is why
  // the Draw link was appearing only on cycle pages before.
  let navWorkspaceId = workspaceId;
  let navCycleId = cycleId;
  // The workspace's live (current) cycle, used to tell whether the operator is currently
  // reviewing a finished cycle rather than the active one.
  let activeCycleId: string | undefined;
  if (title === "EQUB" && tenantId) {
    if (!navWorkspaceId) {
      const ctx = await readTenantContext(cookie, tenantId, "EQUB");
      if (ctx.kind === "ok") {
        navWorkspaceId = ctx.value.workspaceId
          ?? ctx.value.workspaces.find(w => w.audience === "MEMBER")?.workspaceId
          ?? ctx.value.workspaces[0]?.workspaceId;
      }
    }
    if (navWorkspaceId) {
      const current = await readCurrentEqubCycle(cookie, tenantId, navWorkspaceId);
      activeCycleId = current?.equbCycleId;
      if (!navCycleId) navCycleId = activeCycleId;
    }
  }
  // True whenever a cycle other than the live one is open — i.e. the operator is reviewing a
  // past cycle. This drives the History page to offer a way back to the live EQUB (when one
  // exists) and to keep the cycle in view out of the history cards. Note activeCycleId may be
  // undefined when every cycle is finished, in which case any open cycle counts as "past".
  const viewingFinishedCycle = Boolean(cycleId && cycleId !== activeCycleId);
  const navigation = title === "Platform Administration"
    ? platformNavigation
    : audience === "MEMBER"
      ? memberNavigation(tenantId!, title, navWorkspaceId, navCycleId, viewingFinishedCycle)
      : title === "EDIR"
        ? edirNavigation(tenantId!, workspaceId)
        : equbNavigation(tenantId!, workspaceId, navCycleId, viewingFinishedCycle);
  const showSidebar = title !== "EQUB" || audience === "MEMBER" || Boolean(workspaceId);
  const sidebarContext = title === "EQUB" && cycleLabel ? cycleLabel : title;
  const switchTo = resolution?.kind === "ok" ? workspaceSwitchTarget(resolution.value, title === "EDIR" ? "EDIR" : "EQUB") : undefined;
  // "Switch organization" moves between organizations of the SAME product only (switching product
  // is the separate nav-bar control). Show it only when the user actually has more than one
  // organization in the current product — otherwise there is nothing to switch to.
  const sameProductOrgCount = resolution?.kind === "ok" && title !== "Platform Administration"
    ? tenantsForProduct(resolution.value, title).length
    : 0;
  const switchOrganizationHref = title === "Platform Administration" || !tenantId || sameProductOrgCount <= 1
    ? undefined
    : organizationsPath(tenantId, title);
  const sidebarOrganization = title === "Platform Administration"
    ? "BIQUEDIR"
    : audience === "MEMBER" && memberDashboard?.kind === "ok"
      ? memberDashboard.value.memberName || memberDashboard.value.personName
      : tenantName;
  const resolvedPageTitle = pageTitle ?? (audience === "MEMBER" ? "My Overview" : title === "EQUB" || title === "EDIR" && children ? "" : "Overview");
  return <ApplicationShell context={sidebarContext} organization={sidebarOrganization} profileName={profile.name} profileRole={profileRole} profilePhone={profile.phone} profileAvailable={profile.available} showSidebar={showSidebar} navigation={navigation} pageTitle={resolvedPageTitle} switchTo={switchTo} switchOrganizationHref={switchOrganizationHref}>{children ?? (title === "EQUB" ? <EqubWorkspaceView key={`${tenantId}-${workspaceId}-${cycleId}-${equbResolvedView}-${cycleStatus}-${hideCycleId ?? ""}`} tenantId={tenantId!} workspaceId={workspaceId} cycleId={cycleId} cycleStatus={cycleStatus} view={equbResolvedView} memberUserId={memberUserId} hideCycleId={hideCycleId} /> : <SectionCard title="Platform access" description="Your account is authorized for Platform Administration."><p className="ui-muted">Administrative tools are not yet available in this interface.</p></SectionCard>)}</ApplicationShell>;
}

const WORKSPACE_LABEL: Record<"EDIR" | "EQUB", string> = { EDIR: "EDIR", EQUB: "EQUB" };

export function ContextSelector({ resolution }: { resolution: WorkspaceResolution }) {
  if (resolution.state === "NO_ACCESS") {
    const message = resolution.accessReason === "EDIR_MEMBERSHIP_INACTIVE"
      ? "Your EDIR account is inactive, so access to this EDIR is disabled. Contact your EDIR administrator to reactivate it."
      : "You're signed in, but no workspace is available to you. Contact your administrator for access.";
    return <PublicFrame><section className="card"><h1>No workspace access</h1><p className="intro">{message}</p><div className="destination-account"><SignOutButton /></div></section></PublicFrame>;
  }
  const products = availableProductTypes(resolution);
  return <PublicFrame><section className="card destination-card"><h1>Choose a workspace</h1>
    <nav aria-label="Workspaces" className="workspace-choices">
    {products.map(product => {
      const newestOrg = tenantsForProduct(resolution, product)[0];
      const href = newestOrg ? productPath(newestOrg.tenantId, product) : workspaceLandingPath(product);
      return <a className="destination-link" key={product} href={href}><span>{WORKSPACE_LABEL[product]}</span><span aria-hidden="true">→</span></a>;
    })}
    {resolution.platformAvailable && <a className="destination-link" href="/platform"><span>Platform Administration</span><span aria-hidden="true">→</span></a>}
    </nav><div className="destination-account"><SignOutButton /></div>
  </section></PublicFrame>;
}
