import { Index as Header } from "@/src/components/common/header";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { LoadingWorkspace, WorkspaceMessage } from "../../workspace-shared";
import { useAllParticipants, useInvalidateMembers, useReadiness } from "../members-data";
import { positionHolders, type EqubCycle, type MemberResolution, type MembersScope } from "../types";
import { AlreadyEnrolled } from "./already-enrolled";
import { PhoneLookupForm } from "./phone-lookup-form";
import { RegisterMemberForm } from "./register-member-form";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

function Shell({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Header title={translateKey(en.members.addMember)} showBackIcon />
      {children}
    </View>
  );
}

// Look up the phone number, then register / link the member and enroll them.
export function AddMemberScreen({ scope, cycle }: { scope: MembersScope; cycle: EqubCycle }) {
  const [resolution, setResolution] = useState<MemberResolution>();
  const roster = useAllParticipants(scope);
  const readiness = useReadiness(scope);
  const invalidate = useInvalidateMembers(scope);

  if (roster.isLoading || readiness.isLoading) {
    return (
      <Shell>
        <LoadingWorkspace />
      </Shell>
    );
  }

  const maxPositions = readiness.data?.maximumPositions ?? cycle.snapshot.rules.memberCapacity;
  const full = maxPositions !== undefined && (readiness.data?.positionCount ?? 0) >= maxPositions;
  const participantLimit =
    readiness.data?.maximumParticipants != null &&
    (readiness.data.participantCount ?? 0) >= readiness.data.maximumParticipants;
  if (full || participantLimit) {
    return (
      <Shell>
        <WorkspaceMessage
          title={translateKey(en.equb.members.thisCycleIsFull)}
          description={
            full
              ? `All ${maxPositions} positions are taken. To add more members, increase “Max positions” in Setup.`
              : `This EQUB plan allows up to ${readiness.data?.maximumParticipants} participants in a cycle.`
          }
        />
      </Shell>
    );
  }

  if (!resolution) return <PhoneLookupForm scope={scope} onResolved={setResolution} />;
  if (resolution.alreadyEnrolled) {
    return <AlreadyEnrolled resolution={resolution} onBack={() => setResolution(undefined)} />;
  }

  const holders = positionHolders(roster.data ?? []);
  // Never offer more than the cycle's max positions; without one, the held ones plus room for a few.
  const capacity = cycle.snapshot.rules.memberCapacity ?? Math.max(...holders.keys(), 0) + 20;

  return (
    <RegisterMemberForm
      scope={scope}
      resolution={resolution}
      capacity={capacity}
      holders={holders}
      onDone={async () => {
        await invalidate();
        router.back();
      }}
    />
  );
}
