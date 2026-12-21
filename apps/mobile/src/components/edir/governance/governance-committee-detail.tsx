import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { Index as Header } from "@/src/components/common/header";
import { Index as Loading } from "@/src/components/common/loading";
import {
  Index as ContextMenu,
  type MenuItemtype,
} from "@/src/components/common/menu";
import { EmptyState } from "@/src/components/common/empty-state";
import { InfoRow } from "@/src/components/common/workspace-components";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { useTenantStore } from "@/src/store/tenant.store";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { MoreVertical, Pencil, PlusCircle, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { TabScreen, Tabs, TabsProvider } from "react-native-paper-tabs";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";
import {
  deleteCommittee,
  loadCommittee,
  loadEdirData,
  updateCommitteeMembers,
} from "../data";
import { GovernanceCommitteeForm } from "./governance-committee-form";
import { GovernanceCommitteeMembersSheet } from "./governance-committee-members-sheet";

function dateLabel(value: string | null) {
  if (!value) return i18n.t(translateKey(en.common.notSet));
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}

export function GovernanceCommitteeDetailScreen() {
  const { colors } = useTheme();
  const tenant = useTenantStore((state) => state.tenant);
  const tenantId = tenant?.id;
  const selectedWorkspaceId = tenant?.workspaceId;
  const { committeeId: rawCommitteeId } = useLocalSearchParams<{
    committeeId: string;
  }>();
  const committeeId = Array.isArray(rawCommitteeId)
    ? rawCommitteeId[0]
    : rawCommitteeId;
  const queryClient = useQueryClient();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const [deleting, setDeleting] = useState(false);
  const [savingMembers, setSavingMembers] = useState(false);

  const workspaceQuery = useQuery({
    queryKey: ["edir-workspace", tenantId, selectedWorkspaceId],
    queryFn: () => loadEdirData(tenantId!, selectedWorkspaceId),
    enabled: Boolean(tenantId),
    retry: false,
  });
  const workspace = workspaceQuery.data?.workspace;
  const workspaceId = workspace?.workspaceId;
  const canReadGovernance =
    workspaceQuery.data?.actions?.readGovernance === true;
  const canReadMembers = workspaceQuery.data?.actions?.readMembers === true;
  const canManage = workspaceQuery.data?.actions?.manageGovernance === true;
  const committeeQuery = useQuery({
    queryKey: ["edir-committee", tenantId, workspaceId, committeeId],
    queryFn: () => loadCommittee(tenantId!, workspaceId!, committeeId!),
    enabled: Boolean(
      tenantId && workspaceId && committeeId && canReadGovernance,
    ),
    retry: false,
  });
  const committee = committeeQuery.data;

  async function saveMembers(membershipIds: string[]) {
    if (!tenantId || !workspaceId || !committeeId) return;
    setSavingMembers(true);
    try {
      await updateCommitteeMembers(tenantId, workspaceId, committeeId, {
        membershipIds,
      });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["edir-committee", tenantId, workspaceId, committeeId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["edir-governance", tenantId, workspaceId],
        }),
      ]);
      Toast.show({
        type: "success",
        text1: i18n.t(translateKey(en.edir.governance.committeeMembersUpdated)),
      });
      closeBottomSheet();
    } catch (error) {
      Toast.show({
        type: "error",
        text1: i18n.t(
          translateKey(en.edir.governance.couldNotUpdateCommitteeMembers),
        ),
        text2: getErrorMessage(
          error,
          translateKey(en.edir.governance.pleaseTryAgain),
        ),
      });
    } finally {
      setSavingMembers(false);
    }
  }

  function confirmSaveMembers(membershipIds: string[]) {
    if (!committee) return;
    const currentIds = new Set(
      committee.members.map((member) => member.membershipId),
    );
    const nextIds = new Set(membershipIds);
    const addedCount = [...nextIds].filter((id) => !currentIds.has(id)).length;
    const removedCount = [...currentIds].filter(
      (id) => !nextIds.has(id),
    ).length;
    if (!addedCount && !removedCount) {
      closeBottomSheet();
      return;
    }
    openConfirmationModal({
      title: i18n.t(translateKey(en.edir.governance.confirmCommitteeMembers)),
      content: i18n.t(
        translateKey(en.edir.governance.confirmCommitteeMembersMessage),
        { value0: addedCount, value1: removedCount },
      ),
      okButtonText: i18n.t(translateKey(en.common.save)),
      cancelButtonText: i18n.t(translateKey(en.common.cancel)),
      onOk: () => void saveMembers(membershipIds),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
      header: { show: false, showCloseIcon: false },
    });
  }

  function openMembersSheet() {
    if (!committee || !tenantId || !workspaceId) return;
    if (!canReadMembers) {
      Toast.show({
        type: "error",
        text1: i18n.t(
          translateKey(en.edir.governance.memberReadAccessRequired),
        ),
      });
      return;
    }
    openBottomSheet({
      title: (
        <Text disableTranslation variant="titleMedium">
          {i18n.t(translateKey(en.edir.contributions.selectMembers))}
        </Text>
      ),
      snapPoints: "auto",
      fitToContents: true,
      scrollableContent: true,
      children: (
        <GovernanceCommitteeMembersSheet
          tenantId={tenantId}
          workspaceId={workspaceId}
          committeeMembers={committee.members}
          onConfirm={confirmSaveMembers}
          onCancel={closeBottomSheet}
        />
      ),
      containerStyle: {
        header: { paddingHorizontal: 5, paddingBottom: 8 },
        body: { paddingHorizontal: 16 },
      },
    });
  }

  function openEditSheet() {
    if (!committee || !tenantId || !workspaceId) return;
    openBottomSheet({
      title: (
        <Text disableTranslation variant="titleMedium">
          {i18n.t(translateKey(en.edir.governance.editCommittee))}
        </Text>
      ),
      snapPoints: "auto",
      fitToContents: true,
      scrollableContent: true,
      children: (
        <GovernanceCommitteeForm
          tenantId={tenantId}
          workspaceId={workspaceId}
          committeeId={committee.committeeId}
          onClose={closeBottomSheet}
          headerShown={false}
        />
      ),
      containerStyle: {
        header: { paddingHorizontal: 5, paddingBottom: 8 },
        body: { paddingHorizontal: 16 },
      },
    });
  }

  async function deleteCurrentCommittee() {
    if (!tenantId || !workspaceId || !committeeId) return;
    setDeleting(true);
    try {
      await deleteCommittee(tenantId, workspaceId, committeeId);
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["edir-governance", tenantId, workspaceId],
        }),
        queryClient.removeQueries({
          queryKey: ["edir-committee", tenantId, workspaceId, committeeId],
          exact: true,
        }),
      ]);
      Toast.show({
        type: "success",
        text1: i18n.t(translateKey(en.edir.governance.committeeDeleted)),
      });
      router.back();
    } catch (error) {
      Toast.show({
        type: "error",
        text1: i18n.t(translateKey(en.edir.governance.couldNotDeleteCommittee)),
        text2: getErrorMessage(
          error,
          translateKey(en.edir.governance.pleaseTryAgain),
        ),
      });
    } finally {
      setDeleting(false);
    }
  }

  function confirmDeleteCommittee() {
    if (!committee) return;
    openConfirmationModal({
      title: i18n.t(translateKey(en.edir.governance.deleteCommittee)),
      content: i18n.t(
        translateKey(en.edir.governance.deleteCommitteeConfirmation),
        { value0: committee.name },
      ),
      okButtonText: i18n.t(translateKey(en.common.delete)),
      cancelButtonText: i18n.t(translateKey(en.common.cancel)),
      onOk: () => void deleteCurrentCommittee(),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
      header: { show: false, showCloseIcon: false },
    });
  }

  const isLoading =
    workspaceQuery.isLoading ||
    (Boolean(workspaceId && canReadGovernance) && committeeQuery.isLoading);
  if (isLoading) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <Header
          title={
            committee?.name ??
            i18n.t(translateKey(en.edir.governance.committeeDetails))
          }
        />
        <Loading
          className="flex-1"
          showLoadingSpin
          loadingText={translateKey(en.common.loading)}
          spinnerSize="large"
        />
      </View>
    );
  }

  if (
    !tenantId ||
    !workspaceId ||
    !canReadGovernance ||
    !committeeId ||
    workspaceQuery.isError ||
    committeeQuery.isError ||
    !committee
  ) {
    const error = workspaceQuery.error ?? committeeQuery.error;
    const message = !tenantId
      ? translateKey(
          en.edir.governance.selectAnEdirOrganizationToManageGovernance,
        )
      : error instanceof Error
        ? error.message
        : !workspaceId
          ? translateKey(en.edir.governance.theEdirWorkspaceCouldNotBeLoaded)
          : !canReadGovernance
            ? translateKey(
                en.edir.governance.youDoNotHavePermissionToManageGovernance,
              )
            : translateKey(en.edir.governance.committeeCouldNotBeLoaded);
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <Header
          title={i18n.t(translateKey(en.edir.governance.committeeDetails))}
        />
        <View style={styles.center}>
          <Text disableTranslation>{message}</Text>
          {workspaceQuery.isError || committeeQuery.isError ? (
            <Button
              mode={buttonMode.OUTLINE}
              onPress={() =>
                void (workspaceQuery.isError
                  ? workspaceQuery.refetch()
                  : committeeQuery.refetch())
              }
              title={i18n.t(translateKey(en.common.tryAgain))}
            />
          ) : null}
          <Button
            mode={buttonMode.TEXT}
            onPress={() => router.back()}
            title={i18n.t(translateKey(en.edir.governance.returnToGovernance))}
          />
        </View>
      </View>
    );
  }

  const headerActions: MenuItemtype[] = canManage
    ? [
        {
          title: translateKey(en.common.edit),
          value: "edit",
          leadingIcon: <Pencil size={20} color={colors.primary} />,
          onPress: openEditSheet,
        },
        {
          title: translateKey(en.edir.governance.deleteCommittee),
          value: "delete",
          leadingIcon: <Trash2 size={20} color={colors.error} />,
          onPress: confirmDeleteCommittee,
          disabled: deleting,
        },
      ]
    : [];
  const headerMenu = headerActions.length ? (
    <ContextMenu
      items={headerActions}
      headerTitle={translateKey(en.edir.governance.committeeActions)}
      icon={<MoreVertical size={22} color={colors.onPrimary} />}
      accessibilityLabel={translateKey(en.edir.governance.committeeActions)}
      showCloseIcon
      closeBeforePress
      style={{ paddingHorizontal: 12 }}
    />
  ) : null;
  const active = committee.status === "ACTIVE";

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header title={committee.name} headerRight={headerMenu} />
      <TabsProvider defaultIndex={0}>
        <Tabs
          uppercase={false}
          style={{
            backgroundColor: colors.surfaceVariant,
            borderRadius: 12,
            overflow: "hidden",
          }}
          tabHeaderStyle={{ marginHorizontal: 16, marginTop: 12 }}
          tabLabelStyle={{ letterSpacing: 0 }}
          mode="fixed"
        >
          <TabScreen label={i18n.t(translateKey(en.common.details))}>
            <View style={[styles.tabContent]}>
              <ScrollView contentContainerStyle={[styles.detailsContent]}>
                <View
                  style={{
                    backgroundColor: colors.surface,
                    padding: 20,
                    borderRadius: 16,
                    borderWidth: StyleSheet.hairlineWidth,
                    borderColor: colors.outlineVariant,
                    gap: 16,
                  }}
                >
                  <InfoRow
                    label={i18n.t(
                      translateKey(en.edir.governance.committeeName),
                    )}
                    value={committee.name}
                  />
                  <InfoRow
                    label={i18n.t(
                      translateKey(en.edir.governance.effectiveFrom),
                    )}
                    value={dateLabel(committee.effectiveFrom)}
                  />
                  <InfoRow
                    label={i18n.t(translateKey(en.edir.governance.effectiveTo))}
                    value={dateLabel(committee.effectiveTo)}
                  />
                  <InfoRow
                    label={i18n.t(translateKey(en.common.status))}
                    value={i18n.t(
                      translateKey(
                        active ? en.common.active : en.common.inactive,
                      ),
                    )}
                  />
                </View>
              </ScrollView>
            </View>
          </TabScreen>
          <TabScreen
            label={i18n.t(translateKey(en.edir.governance.committeeMembers))}
          >
            <View style={styles.tabContent}>
              {canManage ? (
                <View style={styles.addMembersButtonContainer}>
                  <Button
                    mode={buttonMode.OUTLINE}
                    onPress={openMembersSheet}
                    textColor={colors.primary}
                    disabled={savingMembers || !canReadMembers}
                    loading={savingMembers}
                    icon={() => <PlusCircle color={colors.primary} size={20} />}
                    iconPosition="leading"
                    title={i18n.t(
                      translateKey(en.edir.governance.addCommitteeMembers),
                    )}
                  />
                </View>
              ) : null}
              {canManage && !canReadMembers ? (
                <Text
                  disableTranslation
                  style={[
                    styles.permissionHint,
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  {i18n.t(
                    translateKey(en.edir.governance.memberReadAccessRequired),
                  )}
                </Text>
              ) : null}
              <ScrollView contentContainerStyle={styles.membersContent}>
                {committee.members.length ? (
                  committee.members.map((member) => (
                    <View
                      key={member.membershipId}
                      style={[
                        styles.memberRow,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.outlineVariant,
                        },
                      ]}
                    >
                      <Text
                        disableTranslation
                        style={[styles.memberName, { color: colors.onSurface }]}
                      >
                        {member.memberName}
                      </Text>
                      <Text
                        disableTranslation
                        style={{ color: colors.onSurfaceVariant }}
                      >
                        #{member.memberNumber}
                        {member.status !== "ACTIVE"
                          ? ` · ${i18n.t(translateKey(en.common.inactive))}`
                          : ""}
                      </Text>
                    </View>
                  ))
                ) : (
                  <EmptyState
                    message={i18n.t(
                      translateKey(en.edir.governance.noCommitteeMembers),
                    )}
                  />
                )}
              </ScrollView>
            </View>
          </TabScreen>
        </Tabs>
      </TabsProvider>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  tabContent: { flex: 1 },
  detailsContent: { padding: 16, paddingBottom: 24, gap: 12 },
  membersContent: { padding: 16, paddingBottom: 24, gap: 10 },
  addMembersButtonContainer: { marginHorizontal: 16, marginTop: 12 },
  permissionHint: { marginHorizontal: 16, marginTop: 8 },
  memberRow: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    padding: 16,
    gap: 4,
  },
  memberName: { fontFamily: "PlusJakartaSansSemiBold" },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
    padding: 24,
  },
});
