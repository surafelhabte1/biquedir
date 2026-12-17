import { headers } from "next/headers";
import { SignOutButton } from "../auth/sign-out-button";
import type { WorkspaceResolution } from "../../../../../packages/contracts/src/platform/workspace-resolution.ts";
import type { MembershipRole } from "../../../../../packages/contracts/src/edir/index.ts";
import { availableProductTypes, organizationsPath, productPath, readCurrentEqubCycle, readCurrentProfile, readEqubCycleNumbers, readMemberPortalDashboard, readTenantContext, readWorkspaceResolution, tenantsForProduct, workspaceLandingPath, workspaceSwitchTarget } from "../../lib/workspace";
import { PublicFrame } from "../shell/public-frame";
import { ApplicationShell } from "../shell/application-shell";
import type { WorkspaceLinks } from "../shell/workspace-links";
import { toShortWorkspaceHref, workspaceCodesFrom } from "../../lib/workspace-url";
import { edirNavigation } from "../edir/navigation";
import { equbNavigation } from "../equb/navigation";
import { platformNavigation } from "../platform/navigation";
import { EqubWorkspaceView } from "../equb/equb-workspace";
import type { EqubView } from "../equb/presentation";
import { SectionCard } from "../../components/ui";
import { memberNavigation } from "./member-navigation";
import { getT } from "../../i18n/server";
import { readPublicMaintenanceState } from "../../lib/maintenance";
import { getApiOrigin } from "../../lib/api-origin";
import { MaintenanceScreen } from "../platform/maintenance/maintenance-screen";
import { EdirAmountSetupReminder } from "../edir/amount-setup-reminder";
import { SupportAccessBanner } from "../support-access/support-access";

/** Empty amounts on the EDIR's Amount settings page; null unless this officer may set them. */
async function readEdirAmountSetupMissing(cookie: string, tenantId: string, workspaceId: string) {
  try {
    const response = await fetch(`${getApiOrigin()}/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/amount-setup-status`, { headers: { cookie }, cache: "no-store", signal: AbortSignal.timeout(2_500) });
    if (!response.ok) return null;
    const status = await response.json() as { missing?: unknown };
    return Array.isArray(status.missing) ? status.missing.filter((item): item is string => typeof item === "string") : null;
  } catch {
    return null;
  }
}

export async function AccessDenied({ message }: { message?: string } = {}) {
  const t = await getT();
  return <PublicFrame><section className="card"><h1>{t("Access unavailable")}</h1><p className="intro">{message ? t(message) : t("You don't have access to this organization or product.")}</p><a className="ui-button ui-button--primary" href="/welcome">{t("Return to your available destinations")}</a><div className="destination-account"><SignOutButton /></div></section></PublicFrame>;
}

export async function ServiceUnavailable({ message }: { message?: string } = {}) {
  const [t, maintenance] = await Promise.all([getT(), readPublicMaintenanceState()]);
  if (maintenance?.enabled) {
    const cookie = (await headers()).get("cookie") ?? "";
    try {
      const operator = await fetch(`${getApiOrigin()}/api/platform/maintenance/admin-status`, { headers: { cookie }, cache: "no-store", signal: AbortSignal.timeout(2_500) });
      if (!operator.ok) return <MaintenanceScreen state={maintenance} />;
    } catch {
      return <MaintenanceScreen state={maintenance} />;
    }
  }
  return (
    <PublicFrame>
      <section className="card">
        <h1>{t("Service unavailable")}</h1>
        <p className="intro" role="alert">
          {message ? t(message) : t("The backend API service is currently unreachable. Please ensure the API server is running on port 3002 (pnpm dev:api).")}
        </p>
        <div style={{ marginTop: "1.5rem" }}>
          <a className="ui-button ui-button--primary" href="" style={{ textDecoration: "none" }}>
            {t("Retry connection")}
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
      void readEqubCycleNumbers(cookie, tenantId, navWorkspaceId); // used by the shell links below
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
  // Members see their own name in the sidebar header, so the line under it names the EDIR /
  // EQUB they are in instead of the bare product label. Member pages don't always pass the
  // name in, so it is read from the tenant context (cached for this request).
  let memberOrganizationName: string | undefined;
  if (audience === "MEMBER" && tenantId && title !== "Platform Administration") {
    const ctx = await readTenantContext(cookie, tenantId, title);
    memberOrganizationName = (ctx.kind === "ok" ? ctx.value.workspaceName ?? ctx.value.tenantName : undefined) ?? tenantName;
  }
  const sidebarContext = memberOrganizationName ?? (title === "EQUB" && cycleLabel ? cycleLabel : title);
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
    : title !== "EQUB" && audience === "MEMBER" && memberDashboard?.kind === "ok"
      ? memberDashboard.value.memberName || memberDashboard.value.personName
      : tenantName;
  const resolvedPageTitle = pageTitle ?? (audience === "MEMBER" ? title === "EQUB" ? "Overview" : "My Overview" : title === "EQUB" || title === "EDIR" && children ? "" : "Overview");
  const switchOrganizationLabel = title === "EQUB" ? "Switch EQUBs" : "Switch EDIRs";
  // Short page URLs (/edir/ED_0037/...): the shell converts its links with the user's codes, and
  // links without a workspace in them use the one this page shows.
  let workspaceLinks: WorkspaceLinks | undefined;
  if (title !== "Platform Administration" && tenantId) {
    let linkWorkspaceId = workspaceId ?? navWorkspaceId;
    if (!linkWorkspaceId) {
      const ctx = await readTenantContext(cookie, tenantId, title);
      linkWorkspaceId = ctx.kind === "ok" ? ctx.value.workspaceId ?? undefined : undefined;
    }
    const cycles = title === "EQUB" && linkWorkspaceId ? await readEqubCycleNumbers(cookie, tenantId, linkWorkspaceId) : undefined;
    workspaceLinks = {
      codes: resolution?.kind === "ok" ? workspaceCodesFrom(resolution.value.workspaces) : [],
      current: { tenantId, product: title, ...(linkWorkspaceId ? { workspaceId: linkWorkspaceId } : {}), ...(cycles?.length ? { cycles } : {}) },
    };
  }
  // A platform administrator working here through approved support access. The EDIR/EQUB
  // product switch is hidden for them: support access covers only this organization.
  const pageWorkspaceId = workspaceId ?? navWorkspaceId;
  const supportRole = title !== "Platform Administration" && resolution?.kind === "ok"
    ? resolution.value.workspaces.find((item) => item.tenantId === tenantId && item.product === title
      && (!pageWorkspaceId || item.workspaceId === pageWorkspaceId) && /_SUPPORT_(VIEW|EDIT)$/.test(item.role))?.role
    : undefined;
  // Officers who may set amounts are reminded until every amount on Amount settings is filled in.
  let amountReminder: React.ReactNode = null;
  if (title === "EDIR" && audience === "ADMIN" && tenantId) {
    let edirWorkspaceId = workspaceId;
    if (!edirWorkspaceId) {
      const ctx = await readTenantContext(cookie, tenantId, "EDIR");
      edirWorkspaceId = ctx.kind === "ok" ? ctx.value.workspaceId ?? undefined : undefined;
    }
    const missing = edirWorkspaceId ? await readEdirAmountSetupMissing(cookie, tenantId, edirWorkspaceId) : null;
    if (missing?.length) amountReminder = <EdirAmountSetupReminder missing={missing} amountSettingsHref={toShortWorkspaceHref(`${productPath(tenantId, "EDIR")}/amount-settings?edir=${encodeURIComponent(edirWorkspaceId!)}`, workspaceLinks?.codes ?? [])} />;
  }
  return <ApplicationShell context={sidebarContext} organization={sidebarOrganization} profileName={profile.name} profileRole={supportRole ? "Platform support" : profileRole} profilePhone={profile.phone} profileAvailable={profile.available} showSidebar={showSidebar} navigation={supportRole ? navigation.filter((item) => !item.href.includes("/support-access")) : navigation} pageTitle={resolvedPageTitle} switchTo={supportRole ? undefined : switchTo} switchOrganizationHref={switchOrganizationHref} switchOrganizationLabel={switchOrganizationLabel} workspaceLinks={workspaceLinks}>{supportRole && <SupportAccessBanner role={supportRole} />}{amountReminder}{children ?? (title === "EQUB" ? <EqubWorkspaceView key={`${tenantId}-${workspaceId}-${cycleId}-${equbResolvedView}-${cycleStatus}-${hideCycleId ?? ""}`} tenantId={tenantId!} workspaceId={workspaceId} cycleId={cycleId} cycleStatus={cycleStatus} view={equbResolvedView} memberUserId={memberUserId} hideCycleId={hideCycleId} /> : <SectionCard title="Platform access" description="Your account is authorized for Platform Administration."><p className="ui-muted">Administrative tools are not yet available in this interface.</p></SectionCard>)}</ApplicationShell>;
}

const WORKSPACE_LABEL: Record<"EDIR" | "EQUB", string> = { EDIR: "EDIR", EQUB: "EQUB" };
const WORKSPACE_DESCRIPTION: Record<"EDIR" | "EQUB", string> = {
  EDIR: "Member records, contributions, meetings, and community support.",
  EQUB: "Savings cycles, member positions, and payout management.",
};

export async function ContextSelector({ resolution }: { resolution: WorkspaceResolution }) {
  const t = await getT();
  if (resolution.state === "NO_ACCESS") {
    const message = resolution.accessReason === "EDIR_SUBSCRIPTION_LAPSED"
      ? "This EDIR is suspended because its subscription plan was not renewed. Access will return as soon as the plan is renewed. Contact your EDIR administrator."
      : resolution.accessReason === "EDIR_MEMBERSHIP_INACTIVE"
      ? "Your EDIR account is inactive, so access to this EDIR is disabled. Contact your EDIR administrator to reactivate it."
      : "You're signed in, but no workspace is available to you. Contact your administrator for access.";
    return <PublicFrame><section className="card"><h1>{t("No workspace access")}</h1><p className="intro">{t(message)}</p><div className="destination-account"><SignOutButton /></div></section></PublicFrame>;
  }
  const products = availableProductTypes(resolution);
  const destinations = [
    ...products.map(product => {
      // Picking a product opens that product's NEWEST organization directly (our org
      // auto-redirect behavior), falling back to the product list only if none is found.
      const newestOrg = tenantsForProduct(resolution, product)[0];
      return {
        key: product,
        label: WORKSPACE_LABEL[product],
        description: t(WORKSPACE_DESCRIPTION[product]),
        href: newestOrg ? productPath(newestOrg.tenantId, product) : workspaceLandingPath(product),
        count: resolution.workspaces?.length
          ? resolution.workspaces.filter(workspace => workspace.product === product).length
          : tenantsForProduct(resolution, product).length,
        countLabel: "",
      };
    }),
    ...(resolution.platformAvailable ? [{
      key: "PLATFORM",
      label: t("Platform Administration"),
      description: t("Manage platform organizations, plans, and access."),
      href: "/platform",
      count: null,
      countLabel: "",
    }] : []),
  ];
  return (
    <PublicFrame>
      <section className="card destination-card" aria-labelledby="destination-title">
        <div className="destination-heading">
          <span className="destination-eyebrow">{t("BIQUEDIR DESTINATIONS")}</span>
          <h1 id="destination-title">{t("Choose a workspace")}</h1>
          <p>{t("Select the type of organization you want to open.")}</p>
        </div>
        <nav aria-label={t("Workspaces")} className="destination-grid">
          {destinations.map(destination => (
            <a className={`destination-product-card destination-product-card--${destination.key.toLowerCase()}`} key={destination.key} href={destination.href}>
              <span className="destination-product-top">
                <span className="destination-product-icon" aria-hidden="true">
                  {destination.key === "EDIR" ? (
                    <svg viewBox="0 0 24 24"><path d="M12 21V10M5 21v-4a3 3 0 0 1 3-3h4M19 21v-4a3 3 0 0 0-3-3h-4M12 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" /></svg>
                  ) : destination.key === "EQUB" ? (
                    <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M16 8.5c-.8-.8-2-1.2-3.4-1.2-1.8 0-3.1.9-3.1 2.2 0 3.4 6.9 1.3 6.9 4.8 0 1.4-1.4 2.5-3.4 2.5-1.5 0-2.9-.5-3.9-1.5M12 5.5v13" /></svg>
                  ) : (
                    <svg viewBox="0 0 24 24"><path d="M3 21h18M5 21V7l7-4 7 4v14M9 10h1m4 0h1m-6 4h1m4 0h1m-5 7v-4h4v4" /></svg>
                  )}
                </span>
                <span className="destination-product-arrow" aria-hidden="true" />
              </span>
              <span className="destination-product-label">{destination.label}</span>
              <span className="destination-product-description">{destination.description}</span>
              <span className="destination-product-footer">
                {destination.count !== null && <span>{t(destination.count === 1 ? "{count} workspace" : "{count} workspaces", { count: destination.count })}</span>}
                <strong>{t("Continue")}</strong>
              </span>
            </a>
          ))}
        </nav>
        <div className="destination-account"><SignOutButton /></div>
      </section>
    </PublicFrame>
  );
}
