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
          label: "Office title",
          placeholder: "Chairperson",
          mode: textInputMode.OUTLINE,
          maxLength: 120,
        },
      },
      {
        name: "membershipId",
        element: StaticSelect,
        props: {
          label: "Member",
          placeholder: memberPages.isLoading
            ? "Loading members"
            : "Select member",
          options: members.map((member) => ({
            value: member.membershipId,
            label: `${member.memberNumber} · ${member.person.displayName || [member.person.givenName, member.person.fatherName, member.person.grandfatherName].filter(Boolean).join(" ")}`,
          })),
          menuSearch: { placeholder: "Search members", filterKey: "title" },
        },
      },
      {
        name: "committeeId",
        element: StaticSelect,
        props: {
          label: "Committee (optional)",
          placeholder: "No committee",
          options: [
            { value: "", label: "No committee" },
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
        props: { label: "Effective from" },
      },
    ],
    [committees, memberPages.isLoading, members],
  );

  async function save(values: OfficeHolderValues) {
    if (!canReadMembers) {
      Toast.show({
        type: "error",
        text1: "Member access is required to appoint an office holder.",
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
      Toast.show({ type: "success", text1: "Office holder appointed." });
      router.back();
    } catch (error) {
      Toast.show({
        type: "error",
        text1: "Could not appoint office holder",
        text2: getErrorMessage(error, "Please try again."),
      });
    } finally {
      setSaving(false);
    }
  }

  if (!canReadMembers) {
    return (
      <View style={styles.center}>
        <Text disableTranslation>
          Member read access is required to select an office holder.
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
            : "Office holder options could not be loaded."}
        </Text>
        <Button
          mode="outlined"
          onPress={() => {
            if (memberPages.isError) void memberPages.refetch();
            if (governanceQuery.isError) void governanceQuery.refetch();
          }}
        >
          Try again
        </Button>
      </View>
    );
  }

  return (
    <FormWrapper<OfficeHolderValues>
      headerTitle="Appoint office holder"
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
            No active members are available to appoint.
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
              Load more members
            </Button>
          </View>
        ) : undefined
      }
      buttonTitle="Save appointment"
      cancelButtonTitle="Cancel"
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
