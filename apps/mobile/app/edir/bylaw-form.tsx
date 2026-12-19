import {
  BylawFormScreen,
  type BylawFormMode,
} from "@/src/components/common/bylaw/bylaw-form-screen";
import { Index as Header } from "@/src/components/common/header";
import {
  WorkspaceLoading,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import { loadEdirData } from "@/src/components/edir/data";
import { useTenantStore } from "@/src/store/tenant.store";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function EdirBylawFormRoute() {
  const { colors } = useTheme();
  const tenant = useTenantStore((state) => state.tenant);
  const tenantId = tenant?.id;
  const selectedWorkspaceId = tenant?.workspaceId;
  const { mode, articleId } = useLocalSearchParams<{
    mode?: BylawFormMode;
    articleId?: string;
  }>();
  const { data, isLoading } = useQuery({
    queryKey: ["edir-workspace", tenantId, selectedWorkspaceId],
    queryFn: () => loadEdirData(tenantId!, selectedWorkspaceId),
    enabled: Boolean(tenantId),
    retry: false,
  });
  const workspaceId = data?.workspace?.workspaceId;

  if (isLoading || !tenantId || !workspaceId) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <Header title={translateKey(en.common.bylaw)} showBackIcon />
        {isLoading ? (
          <WorkspaceLoading
            label={translateKey(en.edir.loadingYourEdirWorkspace)}
          />
        ) : (
          <WorkspaceMessage
            title={translateKey(en.edir.edirworkspacetsx.workspaceUnavailable)}
            description={translateKey(
              en.edir.selectAnEdirOrganizationToManageItsBylaws,
            )}
          />
        )}
      </View>
    );
  }

  return (
    <BylawFormScreen
      scope={{ product: "edir", tenantId, workspaceId }}
      mode={mode ?? "create"}
      articleId={articleId}
      canManage={data?.actions?.configure === true}
    />
  );
}
