import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { BackupRecoveryReview } from "../../../../../features/platform/backup-recovery-review";
import { AccessDenied, ContextLanding, ServiceUnavailable } from "../../../../../features/workspace/context-view";
import { readPlatformContext } from "../../../../../lib/workspace";

export default async function PlatformBackupRecoveryPage({ params }: { params: Promise<{ restoreId: string }> }) {
  const cookie = (await headers()).get("cookie") ?? "";
  const platform = await readPlatformContext(cookie);
  if (platform.kind === "unauthenticated") redirect("/login");
  if (platform.kind === "denied") return <AccessDenied />;
  if (platform.kind === "unavailable") return <ServiceUnavailable />;
  const { restoreId } = await params;
  return <ContextLanding title="Platform Administration" pageTitle="Recovery review">
    <BackupRecoveryReview restoreId={restoreId} />
  </ContextLanding>;
}
