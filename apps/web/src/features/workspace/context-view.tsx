import { SignOutButton } from "../auth/sign-out-button";
import type { WorkspaceResolution } from "../../../../../packages/contracts/src/platform/workspace-resolution.ts";
import { availableProductTypes, workspaceLandingPath } from "../../lib/workspace";
import { PublicFrame } from "../shell/public-frame";
import { ApplicationShell } from "../shell/application-shell";
import { edirNavigation } from "../edir/navigation";
import { equbNavigation } from "../equb/navigation";
import { platformNavigation } from "../platform/navigation";
import { EqubWorkspaceView } from "../equb/equb-workspace";
import type { EqubView } from "../equb/presentation";
import { SectionCard } from "../../components/ui";

export function AccessDenied() {
  return <PublicFrame><section className="card"><h1>Access unavailable</h1><p className="intro">You don't have access to this organization or product.</p><a className="ui-button ui-button--primary" href="/welcome">Return to your available destinations</a><div className="destination-account"><SignOutButton /></div></section></PublicFrame>;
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

export function ContextLanding({ title, tenantName, tenantId, canSwitch, switchLabel, switchTo, children, workspaceId, cycleId, cycleName, cycleStatus, equbView }: { title: "EDIR" | "EQUB" | "Platform Administration"; tenantName?: string; tenantId?: string; canSwitch: boolean; switchLabel?: string; switchTo?: { label: string; href: string }; children?: React.ReactNode; workspaceId?: string; cycleId?: string; cycleName?: string; cycleStatus?: "active" | "finished"; equbView?: EqubView }) {
  const navigation = title === "Platform Administration" ? platformNavigation : title === "EDIR" ? edirNavigation(tenantId!, workspaceId) : equbNavigation(tenantId!, workspaceId, cycleId);
  // Sidebar appears only once a working context is chosen: an EDIR tenant, or a selected EQUB cycle.
  const showSidebar = title === "EQUB" ? Boolean(cycleId) : true;
  const equbResolvedView: EqubView = equbView ?? "cycles";
  // Inside a cycle, the sidebar is scoped to it, so name it after the cycle.
  const sidebarContext = title === "EQUB" && cycleName ? cycleName : title;
  return <ApplicationShell context={sidebarContext} organization={title === "Platform Administration" ? "BIQUEDIR" : tenantName} canSwitch={canSwitch} switchLabel={switchLabel} switchTo={switchTo} showSidebar={showSidebar} navigation={navigation} pageTitle={title === "EQUB" || title === "EDIR" && children ? "" : "Overview"}>{children ?? (title === "EQUB" ? <EqubWorkspaceView key={`${tenantId}-${workspaceId}-${cycleId}-${equbResolvedView}-${cycleStatus}`} tenantId={tenantId!} workspaceId={workspaceId} cycleId={cycleId} cycleStatus={cycleStatus} view={equbResolvedView} /> : <SectionCard title="Platform access"><p className="ui-muted">Administrative tools are not yet available in this interface.</p></SectionCard>)}</ApplicationShell>;
}

const WORKSPACE_LABEL: Record<"EDIR" | "EQUB", string> = { EDIR: "EDIR", EQUB: "EQUB" };

export function ContextSelector({ resolution }: { resolution: WorkspaceResolution }) {
  if (resolution.state === "NO_ACCESS") {
    return <PublicFrame><section className="card"><h1>No workspace access</h1><p className="intro">You're signed in, but no workspace is available to you. Contact your administrator for access.</p><div className="destination-account"><SignOutButton /></div></section></PublicFrame>;
  }
  const products = availableProductTypes(resolution);
  return <PublicFrame><section className="card destination-card"><h1>Choose a workspace</h1>
    <nav aria-label="Workspaces" className="workspace-choices">
    {products.map(product => <a className="destination-link" key={product} href={workspaceLandingPath(product)}><span>{WORKSPACE_LABEL[product]}</span><span aria-hidden="true">→</span></a>)}
    {resolution.platformAvailable && <a className="destination-link" href="/platform"><span>Platform Administration</span><span aria-hidden="true">→</span></a>}
    </nav><div className="destination-account"><SignOutButton /></div>
  </section></PublicFrame>;
}
