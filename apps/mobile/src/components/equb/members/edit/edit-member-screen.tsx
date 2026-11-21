import { Index as Header } from "@/src/components/common/header";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { LoadingWorkspace, WorkspaceMessage } from "../../workspace-shared";
import { useAllParticipants, useInvalidateMembers, useParticipant } from "../members-data";
import { ownPositions, positionHolders, type EqubCycle, type MembersScope } from "../types";
import { EditMemberForm } from "./edit-member-form";

function Shell({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Header title="Edit member" showBackIcon />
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
          title="Not allowed"
          description="You do not have permission to edit members, or this cycle is finished."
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
        <WorkspaceMessage title="Member unavailable" description="We could not load this member. Go back and try again." />
      </Shell>
    );
  }

  const holders = positionHolders(roster.data ?? []);
  const mine = ownPositions(member.data);
  // Same position set as the add form: up to the cycle's max positions.
  const capacity = cycle.snapshot.rules.memberCapacity ?? Math.max(...holders.keys(), ...mine, 0);

  return (
    <EditMemberForm
      key={member.data.cycleParticipationId}
      scope={scope}
      member={member.data}
      capacity={capacity}
      holders={holders}
      canEditSaving={canEdit}
      // An inactive member can come back only before the cycle starts.
      canReactivate={cycle.lifecycleStatus === "READY"}
      onDone={async () => {
        await invalidate();
        router.back();
      }}
    />
  );
}
