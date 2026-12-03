import { Index as Header } from "@/src/components/common/header";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { Index as Avatar } from "@/src/components/ui/avatar";
import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { useTenantStore } from "@/src/store/tenant.store";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { loadEdirData, loadMembership } from "@/src/components/edir/data";
import { apiRequest } from "@/src/services/api";
import Toast from "@/src/utils/toast";
import { textInputMode, TextInput } from "@/src/components/ui/text-inputs";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import type {
  FamilyPage,
  FamilyRelationship,
  Membership,
} from "../../../../../packages/contracts/src/edir";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { useCallback, useEffect, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  UserRound,
  UserRoundPlus,
} from "lucide-react-native";
import { DatePickerModal } from "react-native-paper-dates";
import type { MenuItemtype } from "@/src/components/common/menu";
import { Select } from "@/src/components/ui/select";
import { z } from "zod";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
const relationshipTypes: { value: string; label: string }[] = [
  { value: "SPOUSE", label: "Spouse" },
  { value: "CHILD", label: "Child" },
  { value: "FATHER", label: "Father" },
  { value: "MOTHER", label: "Mother" },
];

type FamilyRelationshipValues = {
  relatedPersonName: string;
  relationshipType: string;
  effectiveFrom: string;
};

function relationshipSchema(serverDate: string) {
  return z.object({
    relatedPersonName: z
      .string()
      .trim()
      .min(1, "Enter the family member's name.")
      .max(300),
    relationshipType: z
      .string()
      .trim()
      .min(1)
      .max(120)
      .refine(
        (value) =>
          relationshipTypes.some((type) => type.value === value) ||
          /^CUSTOM_SUPPORT:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
            value,
          ),
        "Choose a valid family relationship type.",
      ),
    effectiveFrom: z.iso
      .date()
      .refine((value) => value <= serverDate, "Date cannot be in the future."),
  });
}

function dateFromIso(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function isoFromDate(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function RelationshipTypeField({
  value,
  onChangeText,
  error,
  errorMessage,
}: {
  value: string;
  onChangeText: (value: string) => void;
  error?: boolean;
  errorMessage?: string;
}) {
  const options: MenuItemtype[] = relationshipTypes.map(
    ({ value: option, label }) => ({
      title: label,
      value: option,
      onPress: () => onChangeText(option),
    }),
  );
  if (value.startsWith("CUSTOM_SUPPORT:")) {
    options.push({
      title: "Custom support",
      value,
      onPress: () => onChangeText(value),
    });
  }
  const label = familyRelationshipLabel(value);

  return (
    <Select
      label="Relationship"
      headerTitle="Select relationship"
      value={label}
      data={options}
      errorMessage={error ? errorMessage : undefined}
    />
  );
}

function EffectiveDateField({
  value,
  onChangeText,
  error,
  errorMessage,
  maximumDate,
}: {
  value: string;
  onChangeText: (value: string) => void;
  error?: boolean;
  errorMessage?: string;
  maximumDate: string;
}) {
  const { colors } = useTheme();
  const [datePickerOpen, setDatePickerOpen] = useState(false);

  return (
    <View>
      <Text
        disableTranslation
        style={[styles.fieldLabel, { color: colors.onSurfaceVariant }]}
      >
        Effective from
      </Text>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Choose effective date"
        onPress={() => setDatePickerOpen(true)}
        style={[
          styles.dateField,
          {
            borderColor: error ? colors.error : colors.outline,
            backgroundColor: colors.surface,
          },
        ]}
      >
        <Text
          disableTranslation
          style={{
            color: value ? colors.onSurface : colors.onSurfaceVariant,
          }}
        >
          {value || "Select effective date"}
        </Text>
        <CalendarDays size={18} color={colors.primary} />
      </TouchableOpacity>
      {error && errorMessage && (
        <Text
          disableTranslation
          style={[styles.fieldError, { color: colors.error }]}
        >
          {errorMessage}
        </Text>
      )}
      <DatePickerModal
        locale="en"
        mode="single"
        visible={datePickerOpen}
        onDismiss={() => setDatePickerOpen(false)}
        date={value ? dateFromIso(value) : undefined}
        onConfirm={({ date }) => {
          setDatePickerOpen(false);
          if (date) onChangeText(isoFromDate(date));
        }}
        validRange={{ endDate: dateFromIso(maximumDate) }}
        allowEditing={false}
      />
    </View>
  );
}

const familyFields: FieldConfig<FamilyRelationshipValues>[] = [
  {
    name: "relatedPersonName",
    element: TextInput,
    props: {
      label: "Related person's name",
      placeholder: "Enter a person's name",
      mode: textInputMode.OUTLINE,
      maxLength: 300,
    },
  },
  {
    name: "relationshipType",
    element: RelationshipTypeField,
  },
  {
    name: "effectiveFrom",
    element: EffectiveDateField,
  },
];

function FamilyRelationshipForm({
  serverDate,
  mode,
  initialValues,
  onSubmit,
  onSaved,
  onCancel,
}: {
  serverDate: string;
  mode: "add" | "edit";
  initialValues?: FamilyRelationshipValues;
  onSubmit: (input: FamilyRelationshipValues) => Promise<boolean>;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [saving, setSaving] = useState(false);
  return (
    <View style={{ flex: 1, paddingHorizontal: 0 }}>
      <FormWrapper<FamilyRelationshipValues>
        headerTitle={
          mode === "edit"
            ? "Edit family relationship"
            : "Add family relationship"
        }
        headerShown={false}
        submitButtonPosition="footer"
        defaultValues={
          initialValues ?? {
            relatedPersonName: "",
            relationshipType: "SPOUSE",
            effectiveFrom: serverDate,
          }
        }
        schema={relationshipSchema(serverDate)}
        fields={familyFields.map((field) =>
          field.name === "effectiveFrom"
            ? {
                ...field,
                props: { ...field.props, maximumDate: serverDate },
              }
            : field,
        )}
        buttonTitle={mode === "edit" ? "Save changes" : "Save"}
        cancelButtonTitle="Cancel"
        onCancel={onCancel}
        buttonTitleStyle={{
          fontSize: scale(15),
        }}
        loading={saving}
        disabled={saving}
        onSubmit={(values) => {
          if (saving) return;
          setSaving(true);
          void (async () => {
            try {
              if (await onSubmit(values)) onSaved();
            } catch (error) {
              Toast.show({
                type: "error",
                text1:
                  mode === "edit"
                    ? "Could not update family relationship"
                    : "Could not add family relationship",
                text2:
                  error instanceof Error ? error.message : "Please try again.",
              });
            } finally {
              setSaving(false);
            }
          })();
        }}
        onSuccess={() => {}}
        onError={() => {}}
      />
    </View>
  );
}

function FamilyRelationshipBackHeader({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel="Return to Family Relationships"
      onPress={onPress}
      style={styles.familySheetHeaderAction}
    >
      <ChevronLeft size={18} color={colors.primary} />
      <Text
        disableTranslation
        numberOfLines={1}
        style={[styles.familySheetHeaderText, { color: colors.primary }]}
      >
        Return to Family Relationships
      </Text>
    </TouchableOpacity>
  );
}

function FamilyRelationshipsSheet({
  tenantId,
  workspaceId,
  membershipId,
  serverDate,
  canRead,
  canAdd,
  canEdit,
  canDelete,
  onAdd,
  onUpdate,
  onDelete,
}: {
  tenantId: string;
  workspaceId: string;
  membershipId: string;
  serverDate: string;
  canRead: boolean;
  canAdd: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onAdd: (input: FamilyRelationshipValues) => Promise<boolean>;
  onUpdate: (
    relationshipId: string,
    input: FamilyRelationshipValues,
  ) => Promise<boolean>;
  onDelete: (relationship: FamilyRelationship) => Promise<boolean>;
}) {
  const { colors } = useTheme();
  const setBottomSheetProps = useBottomSheetStore(
    (state) => state.setBottomSheetProps,
  );
  const openModal = useModalStore((state) => state.openModal);
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const [formMode, setFormMode] = useState<"add" | "edit" | null>(null);
  const [selectedRelationship, setSelectedRelationship] =
    useState<FamilyRelationship | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [relationships, setRelationships] = useState<FamilyRelationship[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  const loadRelationships = useCallback(
    async (after?: string) => {
      if (!canRead) {
        setLoading(false);
        return;
      }
      if (after) setLoadingMore(true);
      else setLoading(true);
      setError("");
      try {
        const query = new URLSearchParams({ limit: "20" });
        if (after) query.set("after", after);
        const page = await apiRequest<FamilyPage>(
          `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membershipId)}/family?${query.toString()}`,
        );
        setRelationships((current) =>
          after ? [...current, ...page.relationships] : page.relationships,
        );
        setNextCursor(page.nextCursor);
        setHasMore(page.hasMore);
      } catch (familyError) {
        setError(
          familyError instanceof Error
            ? familyError.message
            : "Could not load family relationships.",
        );
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [canRead, tenantId, workspaceId, membershipId],
  );

  useEffect(() => {
    void loadRelationships();
  }, [loadRelationships]);

  useEffect(() => {
    if (formMode === "add") {
      setBottomSheetProps({ title: "Add family relationship" });
    } else if (formMode === "edit") {
      setBottomSheetProps({ title: "Edit family relationship" });
    } else if (selectedRelationship) {
      setBottomSheetProps({
        title: (
          <FamilyRelationshipBackHeader
            onPress={() => {
              setFormMode(null);
              setSelectedRelationship(null);
            }}
          />
        ),
      });
    } else {
      setBottomSheetProps({ title: "Family relationships" });
    }
  }, [formMode, selectedRelationship, setBottomSheetProps]);

  if (formMode && (formMode === "add" || selectedRelationship)) {
    const editingRelationship =
      formMode === "edit" ? selectedRelationship : null;
    return (
      <FamilyRelationshipForm
        serverDate={serverDate}
        mode={formMode}
        initialValues={
          editingRelationship
            ? {
                relatedPersonName: familyPersonName(editingRelationship.person),
                relationshipType: editingRelationship.relationshipType,
                effectiveFrom: editingRelationship.effectiveFrom,
              }
            : undefined
        }
        onSubmit={(input) =>
          editingRelationship
            ? onUpdate(editingRelationship.relationshipId, input)
            : onAdd(input)
        }
        onCancel={() => setFormMode(null)}
        onSaved={() => {
          setFormMode(null);
          setSelectedRelationship(null);
          void loadRelationships();
        }}
      />
    );
  }

  if (selectedRelationship) {
    const relationship = selectedRelationship;
    const relationshipLabel = familyRelationshipLabel(
      relationship.relationshipType,
    );
    const canManageSelected = canManageRelationship(relationship) && canDelete;
    const canEditSelected = canManageRelationship(relationship) && canEdit;
    return (
      <View style={[styles.content, { padding: 10 }]}>
        <Text
          disableTranslation
          style={[styles.eyebrow, { color: colors.primary }]}
        >
          FAMILY MEMBER
        </Text>
        <Text
          disableTranslation
          style={[styles.title, { color: colors.onSurface }]}
        >
          {familyPersonName(relationship.person)}
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.outline },
          ]}
        >
          <DetailRow label="Relationship" value={relationshipLabel} />
          <DetailRow label="Status" value={relationship.status} />
          <DetailRow label="Life status" value={relationship.lifeStatus} />
          <DetailRow
            label="Effective from"
            value={relationship.effectiveFrom}
          />
          <DetailRow
            label="Effective to"
            value={relationship.effectiveTo ?? "Present"}
          />
          {relationship.person.phone ? (
            <DetailRow label="Phone number" value={relationship.person.phone} />
          ) : null}
        </View>
        <View style={styles.familyActions}>
          {canEditSelected ? (
            <Button
              title="Edit"
              onPress={() => setFormMode("edit")}
              mode={buttonMode.OUTLINE}
              tranparent
              textColor={colors.primary}
              style={{ marginBottom: 0 }}
            />
          ) : null}
          {canManageSelected ? (
            <Button
              title="Delete"
              onPress={() => {
                openConfirmationModal({
                  title: "Delete family member?",
                  content: `Remove ${familyPersonName(relationship.person)} from the current family register? Their relationship history will be preserved.`,
                  okButtonText: "Delete",
                  cancelButtonText: "Cancel",
                  onOk: async () => {
                    setDeleting(true);
                    try {
                      if (await onDelete(relationship)) {
                        setSelectedRelationship(null);
                        void loadRelationships();
                      }
                    } finally {
                      setDeleting(false);
                    }
                  },
                  onCancel: () => {},
                });
                openModal({
                  content: <ConfirmationModal />,
                  showLoadingSpin: false,
                  widthPercent: 90,
                });
              }}
              loading={deleting}
              disabled={deleting}
              mode={buttonMode.TEXT}
              textColor={colors.error}
              style={{ marginBottom: 0 }}
            />
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <View style={(styles.familyList, { marginHorizontal: 10 })}>
      {canAdd && (
        <Button
          title="Add family relationship"
          onPress={() => setFormMode("add")}
          mode={buttonMode.OUTLINE}
          tranparent
          icon={() => <UserRoundPlus size={16} color={colors.primary} />}
          iconPosition="leading"
          textColor={colors.primary}
          style={{
            borderColor: colors.outline,
            marginBottom: 8,
            marginHorizontal: 0,
          }}
          labelStyle={{ fontSize: scale(13) }}
        />
      )}
      {!canRead ? (
        <View style={styles.familyMessage}>
          <Text
            disableTranslation
            style={[styles.familyEmptyText, { color: colors.onSurfaceVariant }]}
          >
            Family register access is required to view existing relationships.
          </Text>
        </View>
      ) : loading ? (
        <ActivityIndicator color={colors.primary} style={styles.familyLoader} />
      ) : error ? (
        <View style={styles.familyMessage}>
          <Text
            disableTranslation
            style={[styles.familyEmptyText, { color: colors.error }]}
          >
            {error}
          </Text>
          <Button
            title="Try again"
            onPress={() => void loadRelationships()}
            mode={buttonMode.TEXT}
            textColor={colors.primary}
            style={styles.familyListButton}
          />
        </View>
      ) : relationships.length === 0 ? (
        <View style={styles.familyMessage}>
          <UserRound size={24} color={colors.onSurfaceVariant} />
          <Text
            disableTranslation
            style={[styles.familyEmptyText, { color: colors.onSurfaceVariant }]}
          >
            No family relationships recorded yet.
          </Text>
        </View>
      ) : (
        relationships.map((relationship) => (
          <FamilyRelationshipRow
            key={relationship.relationshipId}
            relationship={relationship}
            onPress={() => setSelectedRelationship(relationship)}
          />
        ))
      )}
      {hasMore && nextCursor && (
        <Button
          title="Load more"
          onPress={() => void loadRelationships(nextCursor)}
          loading={loadingMore}
          disabled={loadingMore}
          mode={buttonMode.TEXT}
          textColor={colors.primary}
          style={styles.familyListButton}
        />
      )}
    </View>
  );
}

function familyPersonName(person: FamilyRelationship["person"]) {
  return [person.givenName, person.fatherName, person.grandfatherName]
    .filter(Boolean)
    .join(" ");
}

function familyRelationshipLabel(relationshipType: string) {
  return (
    relationshipTypes.find((type) => type.value === relationshipType)?.label ??
    (relationshipType.startsWith("CUSTOM_SUPPORT:")
      ? "Custom support"
      : relationshipType)
  );
}

function canManageRelationship(relationship: FamilyRelationship) {
  return (
    ["ACTIVE", "SUSPENDED"].includes(relationship.status) &&
    relationship.effectiveTo === null
  );
}

function FamilyRelationshipRow({
  relationship,
  onPress,
}: {
  relationship: FamilyRelationship;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const relationshipLabel = familyRelationshipLabel(
    relationship.relationshipType,
  );
  const fullName = familyPersonName(relationship.person);

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`View details for ${fullName}`}
      onPress={onPress}
      style={[
        styles.familyRow,
        {
          borderColor: colors.outline,
          borderWidth: 1,
          marginBottom: 10,
          marginHorizontal: 0,
          borderRadius: 8,
        },
      ]}
    >
      <Avatar
        type="TEXT"
        title={fullName}
        size={38}
        containerStyle={{
          marginRight: 0,
          borderRadius: 50,
          backgroundColor: colors.primary,
        }}
      />
      <View style={styles.familyRowContent}>
        <Text
          disableTranslation
          style={[styles.familyName, { color: colors.onSurface }]}
        >
          {fullName}
        </Text>
        <Text
          disableTranslation
          style={[
            styles.familyRelationshipLabel,
            { color: colors.onSurfaceVariant },
          ]}
        >
          {relationshipLabel} - {relationship.status.toLowerCase()}
        </Text>
      </View>
      <ChevronRight size={18} color={colors.onSurfaceVariant} />
    </TouchableOpacity>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.row, { borderTopColor: colors.outline }]}>
      <Text
        disableTranslation
        style={[styles.label, { color: colors.onSurfaceVariant }]}
      >
        {label}
      </Text>
      <Text
        disableTranslation
        style={[styles.value, { color: colors.onSurface }]}
      >
        {value || "Not provided"}
      </Text>
    </View>
  );
}

function MemberDetails({
  membership,
  canUpdate,
  deactivating,
  activating,
  onEdit,
  onDeactivate,
  onActivate,
}: {
  membership: Membership;
  canUpdate: boolean;
  deactivating: boolean;
  activating: boolean;
  onEdit: () => void;
  onDeactivate: () => void;
  onActivate: () => void;
}) {
  const { colors } = useTheme();
  const person = membership.person;
  const fullName =
    person.givenName ||
    [person.givenName, person.fatherName, person.grandfatherName]
      .filter(Boolean)
      .join(" ");

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text
        disableTranslation
        style={[styles.eyebrow, { color: colors.primary }]}
      >
        MEMBER DETAILS
      </Text>
      <Text
        disableTranslation
        style={[styles.title, { color: colors.onSurface }]}
      >
        {fullName}
      </Text>
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.outline },
        ]}
      >
        <DetailRow label="Member number" value={membership.memberNumber} />
        <DetailRow label="Status" value={membership.status} />
        <DetailRow
          label="Joining date"
          value={new Date(
            `${membership.joinDate}T00:00:00`,
          ).toLocaleDateString()}
        />
        <DetailRow label="Given name" value={person.givenName} />
        <DetailRow label="Father name" value={person.fatherName ?? "-"} />
        <DetailRow
          label="Grandfather name"
          value={person.grandfatherName ?? "-"}
        />
        <DetailRow label="Phone number" value={person.phone ?? "-"} />
        <DetailRow label="Email" value={person.email ?? "-"} />
        {person.identityType && (
          <DetailRow
            label={"Identity type"}
            value={`${person.identityType} - ${person.identityValue ?? "-"}`}
          />
        )}
      </View>
      {canUpdate && (
        <View style={(styles.actions, { gap: 0, marginTop: 0 })}>
          <Button
            title="Edit Person Details"
            onPress={onEdit}
            mode={buttonMode.OUTLINE}
            tranparent
            style={{ borderColor: colors.primary, marginBottom: 8 }}
            textColor={colors.primary}
            labelStyle={{
              fontSize: scale(15),
            }}
          />
          {membership.status === "ACTIVE" && (
            <Button
              title="Deactivate membership"
              onPress={onDeactivate}
              loading={deactivating}
              disabled={deactivating}
              mode={buttonMode.TEXT}
              style={{ borderColor: colors.error }}
              textColor={colors.error}
              labelStyle={{
                fontSize: scale(15),
              }}
            />
          )}
          {membership.status === "INACTIVE" && (
            <Button
              title="Activate membership"
              onPress={onActivate}
              loading={activating}
              disabled={activating}
              mode={buttonMode.TEXT}
              textColor={colors.primary}
              labelStyle={{
                fontSize: scale(15),
              }}
            />
          )}
        </View>
      )}
    </ScrollView>
  );
}

export default function MemberDetail() {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const openModal = useModalStore((state) => state.openModal);
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);

  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const tenantId = useTenantStore((state) => state.tenant?.id);
  const params = useLocalSearchParams<{ membershipId: string }>();
  const membershipId = params.membershipId;
  const [deactivating, setDeactivating] = useState(false);
  const [activating, setActivating] = useState(false);
  const [creatingFamilyRelationship, setCreatingFamilyRelationship] =
    useState(false);
  const {
    data: workspaceData,
    isLoading: isWorkspaceLoading,
    error: workspaceError,
    refetch: refetchWorkspace,
  } = useQuery({
    queryKey: ["edir-workspace", tenantId],
    queryFn: () => loadEdirData(tenantId!),
    enabled: Boolean(tenantId),
    retry: false,
  });
  const workspaceId = workspaceData?.workspace?.workspaceId;
  const {
    data: membership,
    isLoading,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["edir-membership", tenantId, workspaceId, membershipId],
    queryFn: () => loadMembership(tenantId!, workspaceId!, membershipId),
    enabled: Boolean(tenantId && workspaceId && membershipId),
    retry: false,
  });

  const deactivate = async () => {
    if (!tenantId || !workspaceId) return;
    setDeactivating(true);
    try {
      await apiRequest(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membershipId)}`,
        { method: "DELETE" },
      );
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["edir-workspace", tenantId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["edir-members", tenantId, workspaceId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["edir-membership", tenantId, workspaceId, membershipId],
        }),
      ]);
      Toast.show({
        type: "success",
        text1: "Membership deactivated",
        text2: "The member's history and related records were preserved.",
      });
      router.back();
    } catch (deactivationError) {
      Toast.show({
        type: "error",
        text1: "Could not deactivate membership",
        text2:
          deactivationError instanceof Error
            ? deactivationError.message
            : "Please try again.",
      });
    } finally {
      setDeactivating(false);
    }
  };

  const confirmDeactivation = () => {
    if (deactivating) return;
    openConfirmationModal({
      title: "Deactivate membership?",
      content:
        "This will mark the membership inactive. Its history and related records will be preserved.",
      okButtonText: "Deactivate",
      cancelButtonText: "Cancel",
      onOk: () => void deactivate(),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  };

  const activate = async () => {
    if (!tenantId || !workspaceId) return;
    setActivating(true);
    try {
      await apiRequest(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membershipId)}/activate`,
        { method: "POST", data: {} },
      );
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["edir-workspace", tenantId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["edir-members", tenantId, workspaceId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["edir-membership", tenantId, workspaceId, membershipId],
        }),
      ]);
      Toast.show({
        type: "success",
        text1: "Membership activated",
        text2: "The member is active again.",
      });
      router.back();
    } catch (activationError) {
      Toast.show({
        type: "error",
        text1: "Could not activate membership",
        text2:
          activationError instanceof Error
            ? activationError.message
            : "Please try again.",
      });
    } finally {
      setActivating(false);
    }
  };

  const confirmActivation = () => {
    if (activating) return;
    openConfirmationModal({
      title: "Activate membership?",
      content:
        "This will make the membership active again and keep its existing history and related records.",
      okButtonText: "Activate",
      cancelButtonText: "Cancel",
      onOk: () => void activate(),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  };

  const canReadFamily = Boolean(
    membership?.status === "ACTIVE" &&
    workspaceData?.workspace?.status === "ACTIVE" &&
    workspaceData.actions?.readFamily,
  );
  const canAddFamilyRelationship = Boolean(
    membership?.status === "ACTIVE" &&
    workspaceData?.workspace?.status === "ACTIVE" &&
    workspaceData.serverDate &&
    workspaceData.actions?.manageFamily &&
    workspaceData.actions?.createPerson,
  );
  const canEditFamilyRelationship = canAddFamilyRelationship;
  const canDeleteFamilyRelationship = Boolean(
    membership?.status === "ACTIVE" &&
    workspaceData?.workspace?.status === "ACTIVE" &&
    workspaceData.serverDate &&
    workspaceData.actions?.manageFamily,
  );
  const canOpenFamilyRelationships = canReadFamily || canAddFamilyRelationship;

  const createFamilyRelationship = async (input: {
    relatedPersonName: string;
    relationshipType: string;
    effectiveFrom: string;
  }) => {
    if (!tenantId || !workspaceId || !membership || creatingFamilyRelationship)
      return false;
    setCreatingFamilyRelationship(true);
    try {
      await apiRequest(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membershipId)}/family`,
        { method: "POST", data: input },
      );
      await queryClient.invalidateQueries({
        queryKey: ["edir-membership", tenantId, workspaceId, membershipId],
      });
      Toast.show({
        type: "success",
        text1: "Family relationship added",
        text2: "The relationship was recorded in the member's family register.",
      });
      return true;
    } catch (familyError) {
      Toast.show({
        type: "error",
        text1: "Could not add family relationship",
        text2:
          familyError instanceof Error
            ? familyError.message
            : "Please try again.",
      });
      return false;
    } finally {
      setCreatingFamilyRelationship(false);
    }
  };

  const updateFamilyRelationship = async (
    relationshipId: string,
    input: FamilyRelationshipValues,
  ) => {
    if (!tenantId || !workspaceId || !membership) return false;
    try {
      await apiRequest(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membershipId)}/family/${encodeURIComponent(relationshipId)}`,
        { method: "PATCH", data: input },
      );
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["edir-membership", tenantId, workspaceId, membershipId],
        }),
        queryClient.invalidateQueries({ queryKey: ["edir-members"] }),
      ]);
      Toast.show({
        type: "success",
        text1: "Family relationship updated",
        text2: "The updated details were saved to the family register.",
      });
      return true;
    } catch (familyError) {
      Toast.show({
        type: "error",
        text1: "Could not update family relationship",
        text2:
          familyError instanceof Error
            ? familyError.message
            : "Please try again.",
      });
      return false;
    }
  };

  const deleteFamilyRelationship = async (relationship: FamilyRelationship) => {
    if (!tenantId || !workspaceId || !membership || !workspaceData?.serverDate)
      return false;
    try {
      await apiRequest(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/memberships/${encodeURIComponent(membershipId)}/family/${encodeURIComponent(relationship.relationshipId)}/end`,
        {
          method: "POST",
          data: { effectiveTo: workspaceData.serverDate },
        },
      );
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["edir-workspace", tenantId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["edir-membership", tenantId, workspaceId, membershipId],
        }),
      ]);
      Toast.show({
        type: "success",
        text1: "Family member removed",
        text2: "The relationship history was preserved.",
      });
      return true;
    } catch (familyError) {
      Toast.show({
        type: "error",
        text1: "Could not remove family member",
        text2:
          familyError instanceof Error
            ? familyError.message
            : "Please try again.",
      });
      return false;
    }
  };

  const openFamilyRelationships = () => {
    if (!canOpenFamilyRelationships || !tenantId || !workspaceId) return;
    openBottomSheet({
      title: "Family relationships",
      snapPoints: "auto",
      showCloseIcon: true,
      containerStyle: {
        body: {
          borderTopLeftRadius: 16,
          borderTopRightRadius: 16,
          paddingHorizontal: 10,
        },
        header: {
          paddingHorizontal: 16,
        },
      },
      children: (
        <FamilyRelationshipsSheet
          tenantId={tenantId}
          workspaceId={workspaceId}
          membershipId={membershipId}
          serverDate={workspaceData?.serverDate ?? ""}
          canRead={canReadFamily}
          canAdd={canAddFamilyRelationship}
          canEdit={canEditFamilyRelationship}
          canDelete={canDeleteFamilyRelationship}
          onAdd={createFamilyRelationship}
          onUpdate={updateFamilyRelationship}
          onDelete={deleteFamilyRelationship}
        />
      ),
    });
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header
        title="Member details"
        headerRight={
          canOpenFamilyRelationships ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="View family relationships"
              disabled={creatingFamilyRelationship}
              onPress={openFamilyRelationships}
              style={styles.headerAction}
            >
              <UserRound size={18} color={colors.onPrimary} />
              <Text
                disableTranslation
                style={[styles.headerActionText, { color: colors.onPrimary }]}
              >
                Family / Related persons
              </Text>
            </TouchableOpacity>
          ) : undefined
        }
      />
      {!tenantId ? (
        <View style={styles.center}>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            Select an organization to view this member.
          </Text>
          <Button
            title="Return to members"
            onPress={() => router.back()}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        </View>
      ) : isWorkspaceLoading || (Boolean(workspaceId) && isLoading) ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : workspaceError || !workspaceId || error ? (
        <View style={styles.center}>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            {workspaceError || !workspaceId
              ? "Could not load the active Edir workspace."
              : "Could not load this member. Their access or membership may have changed."}
          </Text>
          <Button
            title="Try again"
            onPress={() =>
              void (workspaceError || !workspaceId
                ? refetchWorkspace()
                : refetch())
            }
            loading={isFetching || isWorkspaceLoading}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
          <Button
            title="Return to members"
            onPress={() => router.back()}
            mode={buttonMode.TEXT}
            tranparent
            textColor={colors.primary}
          />
        </View>
      ) : membership ? (
        <MemberDetails
          membership={membership}
          canUpdate={Boolean(
            workspaceData?.actions?.updateMembers &&
            workspaceData.workspace?.status === "ACTIVE",
          )}
          deactivating={deactivating}
          activating={activating}
          onEdit={() =>
            router.push(`/edir/member/${encodeURIComponent(membershipId)}/edit`)
          }
          onDeactivate={confirmDeactivation}
          onActivate={confirmActivation}
        />
      ) : (
        <View style={styles.center}>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            The selected membership is unavailable.
          </Text>
          <Button
            title="Return to members"
            onPress={() => router.back()}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    padding: 16,
    gap: 12,
  },
  actions: {
    gap: 0,
    marginTop: 4,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
    padding: 24,
  },
  eyebrow: {
    fontSize: scale(10),
    letterSpacing: 1.5,
    fontFamily: "PlusJakartaSansBold",
  },
  title: {
    fontSize: scale(20),
    lineHeight: scale(30),
    fontFamily: "PlusJakartaSansBold",
  },
  body: {
    fontSize: scale(12),
    lineHeight: scale(22),
    textAlign: "center",
  },
  card: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
  },
  row: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 12,
  },
  label: {
    fontSize: scale(11),
  },
  value: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
    marginTop: 4,
  },
  headerAction: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
  },
  headerActionText: {
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  fieldLabel: {
    fontSize: scale(12),
    marginBottom: 6,
  },
  dateField: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  fieldError: {
    fontSize: scale(11),
    marginTop: 4,
  },
  familyList: {
    paddingHorizontal: 10,
  },
  familyLoader: {
    marginVertical: 28,
  },
  familyMessage: {
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 28,
  },
  familyEmptyText: {
    fontSize: scale(12),
    textAlign: "center",
  },
  familyListButton: {
    marginHorizontal: 16,
    marginBottom: 8,
  },
  familySheetHeaderAction: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  familySheetHeaderText: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  familyActions: {
    gap: 0,
  },
  familyRow: {
    minHeight: 50,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 15,
    paddingVertical: 10,
    gap: 12,
  },
  familyRowContent: {
    flex: 1,
    gap: 4,
  },
  familyName: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  familyRelationshipLabel: {
    fontSize: scale(11),
  },
});
