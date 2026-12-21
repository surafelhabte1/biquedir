import { Index as Header } from "@/src/components/common/header";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import Button, { buttonMode } from "@/src/components/ui/button";
import { LoadingWorkspace, WorkspaceMessage } from "../../workspace-shared";
import { useAllParticipants, useInvalidateMembers, useReadiness } from "../members-data";
import { cycleCapacityState, positionHolders, toE164, type EqubCycle, type MemberResolution, type MembersScope } from "../types";
import { AlreadyEnrolled } from "./already-enrolled";
import { PhoneLookupForm } from "./phone-lookup-form";
import { RegisterMemberForm } from "./register-member-form";
import {
  MemberPersonRegistrationForm,
} from "@/src/components/common/member-registration";
import type { PersonIdentity } from "../../../../../../../packages/contracts/src/platform/person";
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
  const { colors } = useTheme();
  const [resolution, setResolution] = useState<MemberResolution>();
  const [createdPerson, setCreatedPerson] = useState<PersonIdentity>();
  const [searchPhone, setSearchPhone] = useState("");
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

  if (readiness.error || !readiness.data || roster.error) {
    return (
      <Shell>
        <WorkspaceMessage
          title={translateKey(en.equb.members.cycleCapacityUnavailable)}
          description={translateKey(
            en.equb.members.cycleCapacityUnavailableDescription,
          )}
          action={
            <Button
              title={translateKey(en.common.tryAgain)}
              onPress={() => {
                void readiness.refetch();
                void roster.refetch();
              }}
              loading={readiness.isFetching || roster.isFetching}
              mode={buttonMode.OUTLINE}
              tranparent
              textColor={colors.primary}
            />
          }
        />
      </Shell>
    );
  }

  const capacityState = cycleCapacityState(readiness.data ?? {}, cycle);
  if (capacityState.full) {
    return (
      <Shell>
        <WorkspaceMessage
          title={translateKey(en.equb.members.thisCycleIsFull)}
          description={
            capacityState.positionsFull
              ? `All ${capacityState.maximumPositions} positions are taken. To add more members, increase “Max positions” in Setup.`
              : `This EQUB plan allows up to ${readiness.data?.maximumParticipants} participants in a cycle.`
          }
        />
      </Shell>
    );
  }

  if (!resolution) {
    return (
      <PhoneLookupForm
        scope={scope}
        initialPhone={searchPhone}
        onPhoneSearched={setSearchPhone}
        onResolved={(result) => {
          setSearchPhone(result.phone);
          setCreatedPerson(undefined);
          setResolution(result);
        }}
        onCreate={(phoneDigits) => {
          setSearchPhone(phoneDigits);
          setCreatedPerson(undefined);
          setResolution({ status: "NEW", phone: toE164(phoneDigits) });
        }}
      />
    );
  }
  if (resolution.alreadyEnrolled) {
    return (
      <AlreadyEnrolled
        resolution={resolution}
        onBack={() => {
          setCreatedPerson(undefined);
          setResolution(undefined);
        }}
      />
    );
  }
  if (resolution.status === "NEW" && !createdPerson) {
    return (
      <MemberPersonRegistrationForm
        tenantId={scope.tenantId}
        phone={resolution.phone}
        onBack={() => setResolution(undefined)}
        onCreated={setCreatedPerson}
      />
    );
  }

  const holders = positionHolders(roster.data ?? []);
  // Never offer more than the cycle's max positions; without one, the held ones plus room for a few.
  const capacity = cycle.snapshot.rules.memberCapacity ?? Math.max(...holders.keys(), 0) + 20;

  return (
    <RegisterMemberForm
      scope={scope}
      resolution={resolution}
      createdPerson={createdPerson}
      onChangePerson={() => {
        setCreatedPerson(undefined);
        setResolution(undefined);
      }}
      capacity={capacity}
      holders={holders}
      officerRoles={cycle.snapshot.rules.officerRoles}
      onDone={async () => {
        await invalidate();
        router.back();
      }}
    />
  );
}
