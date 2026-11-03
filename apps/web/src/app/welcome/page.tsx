import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  automaticDestination,
  readWorkspaceResolution,
} from "../../lib/workspace";
import {
  AccessDenied,
  ContextSelector,
  ServiceUnavailable,
} from "../../features/workspace/context-view";

export default async function Welcome() {
  const result = await readWorkspaceResolution(
    (await headers()).get("cookie") ?? "",
  );
  if (result.kind === "unauthenticated") redirect("/login");
  if (result.kind === "denied") return <AccessDenied />;
  if (result.kind === "unavailable") return <ServiceUnavailable />;
  const resolution = result.value;
  const destination = automaticDestination(resolution);
  if (destination) redirect(destination);
  return <ContextSelector resolution={resolution} />;
}
