import { Index as Header } from "@/src/components/common/header";
import { router, type Href } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { LoadingWorkspace, WorkspaceMessage } from "../../workspace-shared";
import {
  useAllParticipants,
  useInvalidateMembers,
  useParticipant,
} from "../members-data";
import {
  ownPositions,
  positionHolders,
  type EqubCycle,
  type MembersScope,
} from "../types";
import { EditMemberForm } from "./edit-member-form";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

function Shell({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Header title={translateKey(en.equb.members.editMember)} showBackIcon />
      {children}
    </View>
  );
}

export function EditMemberScreen({
  scope,
  cycle,
  participationId,
  canEdit,
}: {
  scope: MembersScope;
  cycle: EqubCycle;
  participationId: string;
  canEdit: boolean;
}) {
  const member = useParticipant(scope, participationId);
  const roster = useAllParticipants(scope, canEdit);
  const invalidate = useInvalidateMembers(scope);

  if (!canEdit) {
    return (
      <Shell>
        <WorkspaceMessage
          title={translateKey(en.common.notAllowed)}
          description={translateKey(
            en.equb.members
              .youDoNotHavePermissionToEditMembersOrThisCycleIsFinished,
          )}
        />
      </Shell>
    );
  }
  if (member.isLoading || roster.isLoading) {
    return (
      <Shell>
        <LoadingWorkspace />
      </Shell>
    );
  }
  if (member.error || !member.data) {
    return (
      <Shell>
        <WorkspaceMessage
          title={translateKey(en.equb.members.memberUnavailable)}
          description={translateKey(
            en.equb.members.weCouldNotLoadThisMemberGoBackAndTryAgain,
          )}
        />
      </Shell>
    );
  }

  const holders = positionHolders(roster.data ?? []);
  const mine = ownPositions(member.data);
  // Same position set as the add form: up to the cycle's max positions.
  const capacity =
    cycle.snapshot.rules.memberCapacity ??
    Math.max(...holders.keys(), ...mine, 0);

  return (
    <EditMemberForm
      key={member.data.cycleParticipationId}
      scope={scope}
      member={member.data}
      capacity={capacity}
      holders={holders}
      officerRoles={cycle.snapshot.rules.officerRoles}
      canEditSaving={canEdit}
      // An inactive member can come back only before the cycle starts.
      canReactivate={cycle.lifecycleStatus === "READY"}
      onDone={async () => {
        await invalidate();
        router.back();
      }}
      // A removed member has no detail screen to return to.
      onRemoved={async () => {
        await invalidate();
        router.dismissTo("/equb/members" as Href);
      }}
    />
  );
}
