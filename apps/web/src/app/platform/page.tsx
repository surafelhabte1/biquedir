import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  hasContextChoice, destinationSwitchLabel,
  readPlatformContext,
  readWorkspaceResolution,
} from "../../lib/workspace";
import {
  AccessDenied,
  ContextLanding,
} from "../../features/workspace/context-view";
import { PlatformOverview } from "../../features/platform/overview";

export default async function PlatformLanding() {
  const cookie = (await headers()).get("cookie") ?? "";
  const result = await readPlatformContext(cookie);
  if (result.kind === "unauthenticated") redirect("/login");
  if (result.kind === "denied") return <AccessDenied />;
  const discovery = await readWorkspaceResolution(cookie);
  if (discovery.kind === "unauthenticated") redirect("/login");
  if (discovery.kind === "denied") return <AccessDenied />;
  return (
    <ContextLanding
      title="Platform Administration"
      canSwitch={discovery.kind === "ok" && hasContextChoice(discovery.value)}
      switchLabel={discovery.kind === "ok" ? destinationSwitchLabel(discovery.value) : undefined}
    >
      <PlatformOverview />
    </ContextLanding>
  );
}
