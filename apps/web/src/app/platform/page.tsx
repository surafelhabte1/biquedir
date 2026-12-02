import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  readPlatformContext,
} from "../../lib/workspace";
import {
  AccessDenied,
  ContextLanding,
  ServiceUnavailable,
} from "../../features/workspace/context-view";
import { PlatformOverview } from "../../features/platform/overview";

export default async function PlatformLanding() {
  const cookie = (await headers()).get("cookie") ?? "";
  const result = await readPlatformContext(cookie);
  if (result.kind === "unauthenticated") redirect("/login");
  if (result.kind === "denied") return <AccessDenied />;
  if (result.kind === "unavailable") return <ServiceUnavailable />;
  return (
    <ContextLanding
      title="Platform Administration"
    >
      <PlatformOverview cookie={cookie} />
    </ContextLanding>
  );
}
