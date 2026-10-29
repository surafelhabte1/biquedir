import { Brand } from "./public-frame";
import { SignOutButton } from "../auth/sign-out-button";

export function ApplicationHeader({ context, organization, canSwitch, switchLabel = "Switch organization or product" }: { context: string; organization?: string; canSwitch: boolean; switchLabel?: string }) {
  return <header className="application-header"><Brand /><div className="context-identity">{organization && <><span className="identity-label">Organization</span><strong title={organization}>{organization}</strong></>}<span className="current-context">{context}</span></div><div className="header-actions">{canSwitch && <a className="context-link" href="/contexts">{switchLabel}</a>}<div className="account-control" role="group" aria-label="Account"><SignOutButton /></div></div></header>;
}
