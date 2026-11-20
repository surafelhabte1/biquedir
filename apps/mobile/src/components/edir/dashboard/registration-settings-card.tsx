import { InfoRow } from "@/src/components/common/workspace-components";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type { Workspace } from "../../../../../../packages/contracts/src/edir";
import { DashboardCard } from "./dashboard-card";
import { formatDate } from "./format";

// Registration settings currently in effect (kept from the earlier overview).
export function RegistrationSettingsCard({ workspace }: { workspace: Workspace }) {
  const { colors } = useTheme();
  return (
    <DashboardCard title="Registration configuration" description="Settings currently in effect.">
      {workspace.rule ? (
        <>
          <InfoRow label="Initial membership status" value="Active" />
          <InfoRow
            label="Member numbering"
            value={
              workspace.rule.payload.membership.memberNumberAssignment === "SYSTEM_SEQUENTIAL"
                ? "System-assigned, sequential"
                : "Manual"
            }
          />
          <InfoRow label="Settings version" value={String(workspace.rule.version)} />
          <InfoRow label="Effective from" value={formatDate(workspace.rule.effectiveFrom)} />
        </>
      ) : (
        <Text disableTranslation style={{ color: colors.error, fontSize: scale(12) }}>
          Effective registration settings are unavailable.
        </Text>
      )}
    </DashboardCard>
  );
}
