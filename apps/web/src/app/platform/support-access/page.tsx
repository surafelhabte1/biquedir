import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { PlatformSupportAccess } from "../../../features/support-access/support-access";
import { AccessDenied, ContextLanding, ServiceUnavailable } from "../../../features/workspace/context-view";
import { readPlatformContext } from "../../../lib/workspace";

export default async function PlatformSupportAccessPage() {
  const cookie = (await headers()).get("cookie") ?? "";
  const platform = await readPlatformContext(cookie);
  if (platform.kind === "unauthenticated") redirect("/login");
  if (platform.kind === "denied") return <AccessDenied />;
  if (platform.kind === "unavailable") return <ServiceUnavailable />;
  return <ContextLanding title="Platform Administration" pageTitle="Support access">
    <PlatformSupportAccess />
  </ContextLanding>;
}
