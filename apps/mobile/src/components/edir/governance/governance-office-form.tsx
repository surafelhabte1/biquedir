import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { StaticSelect } from "@/src/components/common/static-select";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { ActivityIndicator, Button } from "react-native-paper";
import { z } from "zod";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import {
  assignOfficeHolder,
  loadGovernanceData,
  loadMembershipPage,
  updateOfficeHolder,
} from "../data";
import { DateField } from "../date-field";
import { Text } from "@/src/components/ui/text";
import {
  OfficeHolderAssign,
  OfficeHolderUpdate,
} from "../../../../../../packages/validation/src/edir";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

type OfficeHolderValues = {
  committeeId: string;
  membershipId: string;
  officeCode: string;
  effectiveFrom: string;
};

const officeHolderSchema = OfficeHolderAssign.extend({
  committeeId: z.union([z.literal(""), z.uuid()]).optional(),
});
const officeHolderUpdateSchema = OfficeHolderUpdate.extend({
  committeeId: z.union([z.literal(""), z.uuid()]).optional(),
  membershipId: z.union([z.literal(""), z.uuid()]).optional(),
});

function today() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function GovernanceOfficeForm({
  tenantId,
  workspaceId,
  canReadMembers,
  canReadGovernance,
  assignmentId,
  onClose,
  headerShown = true,
}: {
  tenantId: string;
  workspaceId: string;
  canReadMembers: boolean;
  canReadGovernance: boolean;
  assignmentId?: string;
  onClose?: () => void;
  headerShown?: boolean;
}) {
  const queryClient = useQueryClient();
  const closeForm = onClose ?? (() => router.back());
  const [saving, setSaving] = useState(false);
  const memberPages = useInfiniteQuery({
    queryKey: ["edir-office-holder-members", tenantId, workspaceId],
    queryFn: ({ pageParam }) =>
      loadMembershipPage(tenantId, workspaceId, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) =>
      page.hasMore ? (page.nextCursor ?? undefined) : undefined,
    enabled: canReadMembers,
    retry: false,
  });
  const governanceQuery = useQuery({
    queryKey: ["edir-governance", tenantId, workspaceId],
    queryFn: () => loadGovernanceData(tenantId, workspaceId),
    enabled: canReadGovernance,
    retry: false,
  });
  const members =
    memberPages.data?.pages
      .flatMap((page) => page.memberships)
      .filter((member) => member.status === "ACTIVE") ?? [];
  const committees =
    governanceQuery.data?.committees.filter(
      (committee) => committee.status === "ACTIVE",
    ) ?? [];
  const assignment = governanceQuery.data?.officeHolders.find(
    (holder) => holder.assignmentId === assignmentId,
  );
  const committeeOptions = committees.map((committee) => ({
    value: committee.committeeId,
    label: committee.name,
  }));
  if (
    assignment?.committeeId &&
    !committeeOptions.some((option) => option.value === assignment.committeeId)
  ) {
    committeeOptions.push({
      value: assignment.committeeId,
      label:
        assignment.committeeName ??
        translateKey(en.edir.governance.noCommittee),
    });
  }
  const memberOptions = members.map((member) => ({
    value: member.membershipId,
    label: `${member.memberNumber} · ${[member.person.givenName, member.person.fatherName, member.person.grandfatherName].filter(Boolean).join(" ")}`,
  }));
  if (
    assignment?.membershipId &&
    !memberOptions.some((option) => option.value === assignment.membershipId)
  ) {
    memberOptions.push({
      value: assignment.membershipId,
      label: `${assignment.memberNumber ?? ""} · ${assignment.memberName}`,
    });
  }
  const fields = useMemo<FieldConfig<OfficeHolderValues>[]>(
    () => [
      {
        name: "officeCode",
        element: TextInput,
        props: {
          label: translateKey(en.edir.governance.officeTitle),
          placeholder: translateKey(en.edir.governance.chairperson, "edir.governance.chairperson"),
          mode: textInputMode.OUTLINE,
          maxLength: 120,
        },
      },
      {
        name: "membershipId",
        element: StaticSelect,
        props: {
          label: translateKey(en.equb.member.member),
          placeholder: memberPages.isLoading
            ? "Loading members"
            : "Select member",
          options: memberOptions,
          menuSearch: { placeholder: translateKey(en.members.searchMembers), filterKey: "title" },
        },
      },
      {
        name: "committeeId",
        element: StaticSelect,
        props: {
          label: translateKey(en.edir.governance.committeeOptional),
          placeholder: translateKey(en.edir.governance.noCommittee),
          options: [
            { value: "", label: translateKey(en.edir.governance.noCommittee) },
            ...committeeOptions,
          ],
        },
      },
      {
        name: "effectiveFrom",
        element: DateField,
        props: { label: translateKey(en.edir.governance.effectiveFrom, "edir.governance.effectiveFrom") },
      },
    ],
    [committeeOptions, memberPages.isLoading, memberOptions],
  );

  async function save(values: OfficeHolderValues) {
    if (!canReadMembers && !assignmentId) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.governance.memberAccessIsRequiredToAppointAnOfficeHolder),
      });
      return;
    }
    setSaving(true);
    try {
      const { committeeId, membershipId, ...details } = values;
      if (assignmentId) {
        await updateOfficeHolder(
          tenantId,
          workspaceId,
          assignmentId,
          {
            ...details,
            committeeId,
            ...(membershipId ? { membershipId } : {}),
          },
        );
      } else {
        await assignOfficeHolder(tenantId, workspaceId, {
          ...details,
          ...(committeeId ? { committeeId } : {}),
          ...(membershipId ? { membershipId } : {}),
        });
      }
      await queryClient.invalidateQueries({
        queryKey: ["edir-governance", tenantId, workspaceId],
      });
      Toast.show({
        type: "success",
        text1: translateKey(
          assignmentId
            ? en.edir.governance.officeHolderUpdated
            : en.edir.governance.officeHolderAppointed,
        ),
      });
      closeForm();
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(
          assignmentId
            ? en.edir.governance.couldNotUpdateOfficeHolder
            : en.edir.governance.couldNotAppointOfficeHolder,
        ),
        text2: getErrorMessage(error, translateKey(en.edir.governance.pleaseTryAgain, "edir.governance.pleaseTryAgain")),
      });
    } finally {
      setSaving(false);
    }
  }

  if (!canReadMembers && !assignmentId) {
    return (
      <View style={styles.center}>
        <Text disableTranslation>
          {translateKey(en.edir.governance.memberReadAccessIsRequiredToSelectAnOfficeHolder)}
        </Text>
      </View>
    );
  }
  if (
    memberPages.isLoading ||
    (canReadGovernance && governanceQuery.isLoading)
  ) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }
  if (memberPages.isError || (canReadGovernance && governanceQuery.isError)) {
    const error = memberPages.error ?? governanceQuery.error;
    return (
      <View style={styles.center}>
        <Text disableTranslation>
          {error instanceof Error
            ? error.message
            : translateKey(en.edir.governance.officeHolderOptionsCouldNotBeLoaded)}
        </Text>
        <Button
          mode="outlined"
          onPress={() => {
            if (memberPages.isError) void memberPages.refetch();
            if (governanceQuery.isError) void governanceQuery.refetch();
          }}
        >
          {i18n.t(translateKey(en.common.tryAgain))}</Button>
      </View>
    );
  }

  if (assignmentId && (!assignment || !canReadGovernance)) {
    return (
      <View style={styles.center}>
        <Text disableTranslation>
          {translateKey(en.edir.governance.officeHolderCouldNotBeLoaded)}
        </Text>
        <Button mode="outlined" onPress={closeForm}>
          {i18n.t(translateKey(en.edir.governance.returnToGovernance))}
        </Button>
      </View>
    );
  }

  return (
    <FormWrapper<OfficeHolderValues>
      key={assignmentId ?? "new-office-holder"}
      headerTitle={translateKey(
        assignmentId
          ? en.edir.governance.editOfficeHolder
          : en.edir.governance.appointOfficeHolder,
      )}
      defaultValues={{
        committeeId: assignment?.committeeId ?? "",
        membershipId: assignment?.membershipId ?? "",
        officeCode: assignment?.officeCode ?? "",
        effectiveFrom: assignment?.effectiveFrom ?? today(),
      }}
      schema={assignmentId ? officeHolderUpdateSchema : officeHolderSchema}
      fields={fields}
      topElement={
        memberOptions.length === 0 ? (
          <Text disableTranslation>
            {translateKey(en.edir.governance.noActiveMembersAreAvailableToAppoint)}
          </Text>
        ) : undefined
      }
      bottomElement={
        memberPages.hasNextPage ? (
          <View style={styles.loadMore}>
            <Button
              mode="text"
              onPress={() => void memberPages.fetchNextPage()}
              loading={memberPages.isFetchingNextPage}
              disabled={memberPages.isFetchingNextPage}
            >
              {i18n.t(translateKey(en.edir.governance.loadMoreMembers))}</Button>
          </View>
        ) : undefined
      }
      buttonTitle={translateKey(
        assignmentId
          ? en.edir.governance.updateAppointment
          : en.edir.governance.saveAppointment,
      )}
      cancelButtonTitle={translateKey(en.common.cancel, "common.cancel")}
      onCancel={closeForm}
      submitButtonPosition="footer"
      loading={saving}
      disabled={saving || memberOptions.length === 0}
      onSubmit={(values) => void save(values)}
      onSuccess={() => {}}
      onError={() => {}}
      headerShown={headerShown}
      embedded={!headerShown}
    />
  );
}

const styles = {
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  } as const,
  loadMore: { alignItems: "center" as const, paddingBottom: 8 },
};
