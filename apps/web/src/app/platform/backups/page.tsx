import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { BackupManager } from "../../../features/platform/backup-manager";
import { AccessDenied, ContextLanding, ServiceUnavailable } from "../../../features/workspace/context-view";
import { readPlatformContext } from "../../../lib/workspace";

export default async function PlatformBackupsPage() {
  const cookie = (await headers()).get("cookie") ?? "";
  const platform = await readPlatformContext(cookie);
  if (platform.kind === "unauthenticated") redirect("/login");
  if (platform.kind === "denied") return <AccessDenied />;
  if (platform.kind === "unavailable") return <ServiceUnavailable />;
  return <ContextLanding title="Platform Administration" pageTitle="Backup and recovery">
    <BackupManager />
  </ContextLanding>;
}
