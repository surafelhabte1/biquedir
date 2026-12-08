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
} from "../data";
import { DateField } from "../date-field";
import { Text } from "@/src/components/ui/text";
import { OfficeHolderAssign } from "../../../../../../packages/validation/src/edir";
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

function today() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function GovernanceOfficeForm({
  tenantId,
  workspaceId,
  canReadMembers,
  canReadGovernance,
}: {
  tenantId: string;
  workspaceId: string;
  canReadMembers: boolean;
  canReadGovernance: boolean;
}) {
  const queryClient = useQueryClient();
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
          options: members.map((member) => ({
            value: member.membershipId,
            label: `${member.memberNumber} · ${member.person.displayName || [member.person.givenName, member.person.fatherName, member.person.grandfatherName].filter(Boolean).join(" ")}`,
          })),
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
            ...committees.map((committee) => ({
              value: committee.committeeId,
              label: committee.name,
            })),
          ],
        },
      },
      {
        name: "effectiveFrom",
        element: DateField,
        props: { label: translateKey(en.edir.governance.effectiveFrom, "edir.governance.effectiveFrom") },
      },
    ],
    [committees, memberPages.isLoading, members],
  );

  async function save(values: OfficeHolderValues) {
    if (!canReadMembers) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.governance.memberAccessIsRequiredToAppointAnOfficeHolder),
      });
      return;
    }
    setSaving(true);
    try {
      const { committeeId, ...details } = values;
      await assignOfficeHolder(tenantId, workspaceId, {
        ...details,
        ...(committeeId ? { committeeId } : {}),
      });
      await queryClient.invalidateQueries({
        queryKey: ["edir-governance", tenantId, workspaceId],
      });
      Toast.show({ type: "success", text1: translateKey(en.edir.governance.officeHolderAppointed) });
      router.back();
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.governance.couldNotAppointOfficeHolder),
        text2: getErrorMessage(error, translateKey(en.edir.governance.pleaseTryAgain, "edir.governance.pleaseTryAgain")),
      });
    } finally {
      setSaving(false);
    }
  }

  if (!canReadMembers) {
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

  return (
    <FormWrapper<OfficeHolderValues>
      headerTitle={translateKey(en.edir.governance.appointOfficeHolder)}
      defaultValues={{
        committeeId: "",
        membershipId: "",
        officeCode: "",
        effectiveFrom: today(),
      }}
      schema={officeHolderSchema}
      fields={fields}
      topElement={
        members.length === 0 ? (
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
      buttonTitle={translateKey(en.edir.governance.saveAppointment)}
      cancelButtonTitle={translateKey(en.common.cancel, "common.cancel")}
      onCancel={() => router.back()}
      submitButtonPosition="footer"
      loading={saving}
      disabled={saving || members.length === 0}
      onSubmit={(values) => void save(values)}
      onSuccess={() => {}}
      onError={() => {}}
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
