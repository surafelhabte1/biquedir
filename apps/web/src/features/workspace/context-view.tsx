import { headers } from "next/headers";
import { SignOutButton } from "../auth/sign-out-button";
import type { WorkspaceResolution } from "../../../../../packages/contracts/src/platform/workspace-resolution.ts";
import { productPath, readCurrentProfile } from "../../lib/workspace";
import { PublicFrame } from "../shell/public-frame";
import { ApplicationShell } from "../shell/application-shell";
import { edirNavigation } from "../edir/navigation";
import { equbNavigation } from "../equb/navigation";
import { platformNavigation } from "../platform/navigation";
import { EqubWorkspaceView } from "../equb/equb-workspace";
import type { EqubView } from "../equb/presentation";
import { SectionCard } from "../../components/ui";
import { memberNavigation } from "./member-navigation";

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

export async function ContextLanding({ title, tenantName, tenantId, canSwitch, switchLabel, children, workspaceId, cycleId, cycleStatus, equbView, audience, pageTitle }: { title: "EDIR" | "EQUB" | "Platform Administration"; tenantName?: string; tenantId?: string; canSwitch: boolean; switchLabel?: string; children?: React.ReactNode; workspaceId?: string; cycleId?: string; cycleStatus?: "active" | "finished"; equbView?: EqubView; audience?: "ADMIN" | "MEMBER"; pageTitle?: string }) {
  const navigation = title === "Platform Administration" ? platformNavigation : audience === "MEMBER" ? memberNavigation(tenantId!, title) : title === "EDIR" ? edirNavigation(tenantId!, workspaceId) : equbNavigation(tenantId!, workspaceId);
  const profileRole = title === "Platform Administration" ? "Platform Administrator" : `${title} ${audience === "MEMBER" ? "Member" : "Administrator"}`;
  const cookie = (await headers()).get("cookie") ?? "";
  const profile = await readCurrentProfile(cookie);
  return <ApplicationShell context={title} organization={title === "Platform Administration" ? "BIQUEDIR" : tenantName} profileRole={profileRole} profilePhone={profile.phone} profileAvailable={profile.available} canSwitch={canSwitch} switchLabel={switchLabel} navigation={navigation} pageTitle={pageTitle ?? (audience === "MEMBER" ? "My Overview" : title === "EQUB" || title === "EDIR" && children ? "" : "Overview")}>{children ?? (title === "EQUB" ? <EqubWorkspaceView key={`${tenantId}-${workspaceId}-${cycleId}-${equbView}-${cycleStatus}`} tenantId={tenantId!} workspaceId={workspaceId} cycleId={cycleId} cycleStatus={cycleStatus} view={equbView} /> : <SectionCard title="Platform access" description="Your account is authorized for Platform Administration."><p className="ui-muted">Administrative tools are not yet available in this interface.</p></SectionCard>)}</ApplicationShell>;
}

export function ContextSelector({ resolution }: { resolution: WorkspaceResolution }) {
  if (resolution.state === "NO_ACCESS") {
    return <PublicFrame><section className="card"><h1>No workspace access</h1><p className="intro">You're signed in, but no organization, product or administrative area is available to you. Contact your administrator for access.</p><div className="destination-account"><SignOutButton /></div></section></PublicFrame>;
  }
  const instruction = resolution.tenants.length ? `Open a product for your organization${resolution.platformAvailable ? " or continue to Platform Administration" : ""}.` : "Continue to Platform Administration.";
  return <PublicFrame><section className="card destination-card"><p className="eyebrow">YOUR AVAILABLE DESTINATIONS</p><h1>Choose where to continue</h1><p className="intro">{instruction}</p>
    <nav aria-label="Available destinations">
    {resolution.platformAvailable && <section className="context-group"><h2>Administration</h2><a className="destination-link" href="/platform"><span>Platform Administration</span><span aria-hidden="true">→</span></a></section>}
    {resolution.tenants.map(tenant => <section className="context-group" key={tenant.tenantId}><h2>{tenant.name}</h2><div className="context-products">{tenant.products.map(product => <a className="destination-link" key={product} href={productPath(tenant.tenantId, product)}><span>{product}</span><span aria-hidden="true">→</span></a>)}</div></section>)}
    </nav><div className="destination-account"><SignOutButton /></div>
  </section></PublicFrame>;
}
