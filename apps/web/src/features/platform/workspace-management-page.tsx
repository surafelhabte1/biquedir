import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AccessDenied, ContextLanding, ServiceUnavailable } from "../workspace/context-view";
import { hasContextChoice, destinationSwitchLabel, readPlatformContext, readWorkspaceResolution } from "../../lib/workspace";
import { PlatformWorkspaceManager } from "./workspace-manager";

export async function PlatformWorkspaceManagementPage({ product }: { product: "EDIR" | "EQUB" }) {
  const cookie = (await headers()).get("cookie") ?? "";
  const context = await readPlatformContext(cookie);
  if (context.kind === "unauthenticated") redirect("/login");
  if (context.kind === "denied") return <AccessDenied />;
  if (context.kind === "unavailable") return <ServiceUnavailable />;
  const resolution = await readWorkspaceResolution(cookie);
  if (resolution.kind === "unauthenticated") redirect("/login");
  if (resolution.kind === "denied") return <AccessDenied />;
  if (resolution.kind === "unavailable") return <ServiceUnavailable />;

  return (
    <ContextLanding
      title="Platform Administration"
      canSwitch={hasContextChoice(resolution.value)}
      switchLabel={destinationSwitchLabel(resolution.value)}
    >
      <PlatformWorkspaceManager product={product} />
    </ContextLanding>
  );
}
