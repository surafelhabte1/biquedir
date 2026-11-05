import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import {
  hasContextChoice, destinationSwitchLabel,
  readTenantContext,
  readWorkspaceResolution,
  workspaceSwitchTarget,
} from "../../../../lib/workspace";
import {
  AccessDenied,
  ContextLanding,
  ServiceUnavailable,
} from "../../../../features/workspace/context-view";
import { EdirOverview } from "../../../../features/edir/overview";

export default async function ProductLanding({
  params,
  searchParams,
}: {
  params: Promise<{ tenantId: string; product: string }>;
  searchParams: Promise<{ edir?: string; equb?: string; cycle?: string }>;
}) {
  const { tenantId, product } = await params;
  const { edir, equb, cycle } = await searchParams;
  if (product !== "edir" && product !== "equb") notFound();
  const cookie = (await headers()).get("cookie") ?? "";
  const result = await readTenantContext(
    cookie,
    tenantId,
    product === "edir" ? "EDIR" : "EQUB",
  );
  if (result.kind === "unauthenticated") redirect("/login");
  if (result.kind === "denied") return <AccessDenied />;
  if (result.kind === "unavailable") return <ServiceUnavailable />;
  const discovery = await readWorkspaceResolution(cookie);
  if (discovery.kind === "unauthenticated") redirect("/login");
  if (discovery.kind === "denied") return <AccessDenied />;
  if (discovery.kind === "unavailable") return <ServiceUnavailable />;
  return (
    <ContextLanding
      title={result.value.product}
      tenantName={result.value.tenantName}
      tenantId={result.value.tenantId}
      workspaceId={product === "edir" ? typeof edir === "string" ? edir : undefined : typeof equb === "string" ? equb : undefined}
      cycleId={product === "equb" && typeof cycle === "string" ? cycle : undefined}
      canSwitch={discovery.kind === "ok" && hasContextChoice(discovery.value)}
      switchLabel={discovery.kind === "ok" ? destinationSwitchLabel(discovery.value) : undefined}
      switchTo={discovery.kind === "ok" ? workspaceSwitchTarget(discovery.value, product === "edir" ? "EDIR" : "EQUB") : undefined}
    >
      {product === "edir" ? (
        <EdirOverview
          tenantId={result.value.tenantId}
          cookie={cookie}
          workspaceId={typeof edir === "string" ? edir : undefined}
        />
      ) : undefined}
    </ContextLanding>
  );
}
