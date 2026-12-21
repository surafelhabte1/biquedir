import { Index as Header } from "@/src/components/common/header";
import {
  WorkspaceLoading,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import Button, { buttonMode } from "@/src/components/ui/button";
import { useTenantStore } from "@/src/store/tenant.store";
import { View, type ReactNode } from "react-native";
import { useTheme } from "react-native-paper";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import { useMemberContributions } from "./member-contribution-data";

export type MemberContributionRouteContext = {
  tenantId: string;
  data: NonNullable<ReturnType<typeof useMemberContributions>["data"]>;
  loading: boolean;
  refreshing: boolean;
  onRefresh: () => void;
};

export function MemberContributionRouteShell({
  title,
  showBackIcon = true,
  formHeader = false,
  children,
}: {
  title: string;
  showBackIcon?: boolean;
  formHeader?: boolean;
  children: (context: MemberContributionRouteContext) => ReactNode;
}) {
  const { colors } = useTheme();
  const tenant = useTenantStore((state) => state.tenant);
  const tenantId = tenant?.id ?? "";
  const isMember = tenant?.audience === "MEMBER";
  const contributions = useMemberContributions(tenantId, isMember);
  const ready =
    isMember && !contributions.isLoading && Boolean(contributions.data);

  let content: ReactNode;
  if (!isMember) {
    content = (
      <WorkspaceMessage
        title={translateKey(en.edir.contributions.memberContributionsUnavailable)}
        description={translateKey(
          en.edir.contributions.memberPortalAccessRequired,
        )}
      />
    );
  } else if (contributions.isLoading) {
    content = (
      <WorkspaceLoading
        label={translateKey(en.edir.contributions.loadingContributions)}
      />
    );
  } else if (contributions.error || !contributions.data) {
    content = (
      <WorkspaceMessage
        title={translateKey(
          en.edir.contributions.memberContributionsUnavailable,
        )}
        description={translateKey(
          en.edir.contributions.couldNotLoadMemberContributions,
        )}
        action={
          <Button
            title={translateKey(en.common.tryAgain)}
            onPress={() => void contributions.refetch()}
            loading={contributions.isFetching}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        }
      />
    );
  } else {
    content = children({
      tenantId,
      data: contributions.data,
      loading: contributions.isLoading,
      refreshing: contributions.isRefetching,
      onRefresh: () => void contributions.refetch(),
    });
  }

  if (ready && formHeader) return <>{content}</>;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Header title={title} showBackIcon={showBackIcon} />
      {content}
    </View>
  );
}
