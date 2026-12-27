import { Index as Header } from "@/src/components/common/header";
import {
  WorkspaceLoading,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import Button, { buttonMode } from "@/src/components/ui/button";
import type { ReactElement, ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import type { AvailableActions } from "../../../../../../packages/contracts/src/edir";
import {
  useContributions,
  useEdirWorkspaceContext,
  type ContributionScope,
} from "./contribution-data";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export type ContributionRouteContext = {
  scope: ContributionScope;
  actions: AvailableActions;
  contributions: ReturnType<typeof useContributions>;
};

// Loads the workspace and contribution register for a nested contribution
// route and shows loading / error states. With `formHeader`, the header is
// left to the FormWrapper once everything is ready.
export function ContributionRouteShell({
  title,
  titleForContext,
  headerRightForContext,
  formHeader = false,
  animateBackIcon,
  children,
}: {
  title: string;
  titleForContext?: (
    context: ContributionRouteContext,
  ) => string | ReactElement;
  headerRightForContext?: (context: ContributionRouteContext) => ReactNode;
  formHeader?: boolean;
  /** Pass false to show a still back button. */
  animateBackIcon?: boolean;
  children: (context: ContributionRouteContext) => ReactNode;
}) {
  const { colors } = useTheme();
  const workspace = useEdirWorkspaceContext();
  const scope = {
    tenantId: workspace.tenantId,
    workspaceId: workspace.workspaceId,
  };
  const canRead = workspace.actions?.readContributions === true;
  const contributions = useContributions(scope, canRead);

  const loading =
    workspace.query.isLoading || (canRead && contributions.isLoading);
  const ready = Boolean(
    !loading &&
    workspace.actions &&
    scope.workspaceId &&
    canRead &&
    contributions.data,
  );

  let content: ReactNode;
  let headerRight: ReactNode = null;
  let headerTitle: string | ReactElement = title;
  if (loading) {
    content = (
      <WorkspaceLoading
        label={translateKey(en.edir.contributions.loadingContributions)}
      />
    );
  } else if (
    workspace.query.error ||
    !scope.workspaceId ||
    !workspace.actions
  ) {
    content = (
      <WorkspaceMessage
        title={translateKey(en.edir.edirworkspacetsx.workspaceUnavailable)}
        description={translateKey(
          en.edir.selectAnEdirOrganizationToViewItsContributions,
        )}
      />
    );
  } else if (!canRead) {
    content = (
      <WorkspaceMessage
        title={translateKey(en.edir.contributions.contributionsUnavailable)}
        description={translateKey(
          en.edir.contributions.youDoNotHavePermissionToViewContributions,
        )}
      />
    );
  } else if (contributions.error || !contributions.data) {
    content = (
      <WorkspaceMessage
        title={translateKey(en.edir.contributions.contributionsUnavailable)}
        description={translateKey(
          en.edir.contributions
            .weCouldntLoadTheContributionRegisterCheckYourConnectionAndTryAgain,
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
    const context = { scope, actions: workspace.actions, contributions };
    headerTitle = titleForContext?.(context) ?? title;
    headerRight = headerRightForContext?.(context);
    content = children(context);
  }

  if (ready && formHeader) return <>{content}</>;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Header
        title={headerTitle}
        headerRight={headerRight}
        showBackIcon
        animateBackIcon={animateBackIcon}
      />
      {content}
    </View>
  );
}

// Full-screen message with its own header, for form routes (`formHeader`)
// whose record could not be found.
export function FormRouteMessage({
  header,
  title,
  description,
}: {
  header: string;
  title: string;
  description: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Header title={header} showBackIcon />
      <WorkspaceMessage title={title} description={description} />
    </View>
  );
}
