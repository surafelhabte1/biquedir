import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { readWorkspaceResolution } from "../../lib/workspace";
import { AccessDenied, ContextSelector, ServiceUnavailable } from "../../features/workspace/context-view";

export default async function Contexts() {
  const result = await readWorkspaceResolution((await headers()).get("cookie") ?? "");
  if (result.kind === "unauthenticated") redirect("/login");
  if (result.kind === "denied") return <AccessDenied />;
  if (result.kind === "unavailable") return <ServiceUnavailable />;
  // Explicit selection never performs the login-entry automatic redirect.
  return <ContextSelector resolution={result.value} />;
}
