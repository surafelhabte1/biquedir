import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import {
  Index as ContextMenu,
  type MenuItemtype,
} from "@/src/components/common/menu";
import { InfoRow } from "@/src/components/common/workspace-components";
import { Text } from "@/src/components/ui/text";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import {
  endOfficeHolder,
  type EdirCommittee,
  type OfficeHolder,
} from "../data";
import { GovernanceCommitteeForm } from "./governance-committee-form";
import { GovernanceOfficeForm } from "./governance-office-form";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";
import Button, { buttonMode } from "../../ui/button";
import {
  CalendarDays,
  ChevronRight,
  MoreVertical,
  PlusCircle,
} from "lucide-react-native";
import { scale } from "react-native-size-matters";

type GovernanceItem = {
  id: string;
  name: string;
  details: string;
  status: string;
  searchText: string;
  committee?: EdirCommittee;
  officeHolder?: OfficeHolder;
};

type GovernanceRecordListProps = {
  kind: "committees" | "officeHolders";
  committees: EdirCommittee[];
  officeHolders: OfficeHolder[];
  tenantId: string;
  workspaceId: string;
  canManage: boolean;
  canReadMembers: boolean;
  canReadGovernance: boolean;
  refreshing: boolean;
  onRefresh: () => void;
};

function dateLabel(value: string | null) {
  if (!value) return i18n.t(translateKey(en.common.notSet));
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}

function today() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function GovernanceRecordList({
  kind,
  committees,
  officeHolders,
  tenantId,
  workspaceId,
  canManage,
  canReadMembers,
  canReadGovernance,
  refreshing,
  onRefresh,
}: GovernanceRecordListProps) {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  async function endOfficeHolderRecord(holder: OfficeHolder) {
    setProcessingId(holder.assignmentId);
    try {
      const currentDate = today();
      const effectiveTo =
        currentDate < holder.effectiveFrom ? holder.effectiveFrom : currentDate;
      await endOfficeHolder(tenantId, workspaceId, holder.assignmentId, {
        effectiveTo,
      });
      await queryClient.invalidateQueries({
        queryKey: ["edir-governance", tenantId, workspaceId],
      });
      Toast.show({
        type: "success",
        text1: i18n.t(translateKey(en.edir.governance.appointmentEnded)),
      });
    } catch (error) {
      Toast.show({
        type: "error",
        text1: i18n.t(translateKey(en.edir.governance.couldNotEndAppointment)),
        text2: getErrorMessage(
          error,
          translateKey(
            en.edir.governance.pleaseTryAgain,
            "edir.governance.pleaseTryAgain",
          ),
        ),
      });
    } finally {
      setProcessingId(null);
    }
  }

  function confirmEndOfficeHolder(holder: OfficeHolder) {
    openConfirmationModal({
      title: i18n.t(translateKey(en.edir.governance.endAppointment)),
      content: i18n.t(
        translateKey(en.edir.governance.archiveOfficeHolderConfirmation),
        { value0: holder.officeCode, value1: holder.memberName },
      ),
      okButtonText: i18n.t(translateKey(en.edir.governance.endAppointment2)),
      cancelButtonText: i18n.t(translateKey(en.common.cancel)),
      onOk: () => void endOfficeHolderRecord(holder),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  }

  const isCommittees = kind === "committees";

  function openRecordForm(id?: string) {
    const titleKey = isCommittees
      ? id
        ? en.edir.governance.editCommittee
        : en.edir.governance.addCommittee
      : id
        ? en.edir.governance.editOfficeHolder
        : en.edir.governance.appointOfficeHolder;

    openBottomSheet({
      title: (
        <Text disableTranslation variant="titleMedium">
          {i18n.t(translateKey(titleKey))}
        </Text>
      ),
      snapPoints: "auto",
      fitToContents: true,
      scrollableContent: true,
      children: isCommittees ? (
        <GovernanceCommitteeForm
          tenantId={tenantId}
          workspaceId={workspaceId}
          committeeId={id}
          onClose={closeBottomSheet}
          headerShown={false}
        />
      ) : (
        <GovernanceOfficeForm
          tenantId={tenantId}
          workspaceId={workspaceId}
          canReadMembers={canReadMembers}
          canReadGovernance={canReadGovernance}
          assignmentId={id}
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

  const items: GovernanceItem[] = isCommittees
    ? committees.map((committee) => ({
        id: committee.committeeId,
        name: committee.name,
        details: dateLabel(committee.effectiveFrom),
        status: committee.status,
        searchText: [
          committee.name,
          committee.effectiveFrom,
          committee.effectiveTo,
          committee.status,
        ]
          .filter(Boolean)
          .join(" "),
        committee,
      }))
    : officeHolders.map((holder) => ({
        id: holder.assignmentId,
        name: holder.officeCode,
        details: [holder.memberName, holder.memberNumber, holder.committeeName]
          .filter(Boolean)
          .join(" "),
        status: holder.effectiveTo ? "INACTIVE" : "ACTIVE",
        searchText: [
          holder.officeCode,
          holder.memberName,
          holder.memberNumber,
          holder.committeeName,
          holder.effectiveFrom,
          holder.effectiveTo,
        ]
          .filter(Boolean)
          .join(" "),
        officeHolder: holder,
      }));
  const titleKey = isCommittees
    ? en.edir.governance.committeesTitle
    : en.edir.governance.officeHolders;
  const addTitleKey = isCommittees
    ? en.edir.governance.addCommittee
    : en.edir.governance.appointOfficeHolder;
  const addActionItems: MenuItemtype[] = canManage
    ? [
        {
          title: translateKey(addTitleKey),
          value: "add",
          leadingIcon: <PlusCircle size={18} color={colors.primary} />,
          onPress: () => openRecordForm(),
        },
      ]
    : [];

  return (
    <SearchableFilterListScreen<GovernanceItem>
      items={items}
      totalCount={items.length}
      page={page}
      pageSize={pageSize}
      onPageChange={setPage}
      onPageSizeChange={(size) => {
        setPageSize(size);
        setPage(1);
      }}
      defaultPageSize={10}
      clientSidePagination
      collapsible
      title={translateKey(titleKey)}
      itemLabel={translateKey(titleKey)}
      searchPlaceholder={translateKey(
        isCommittees
          ? en.edir.governance.committeeName
          : en.edir.governance.officeTitle,
      )}
      emptyTitle={translateKey(titleKey)}
      emptyMessage={translateKey(
        isCommittees
          ? en.edir.governance.noCommitteesRecorded
          : en.edir.governance.noOfficeHoldersRecorded,
      )}
      noResultsMessage={translateKey(en.common.noResultsFound)}
      refreshing={refreshing}
      onRefresh={onRefresh}
      headerActions={
        addActionItems.length ? (
          <ContextMenu
            items={addActionItems}
            headerTitle={translateKey(titleKey)}
            icon={<MoreVertical size={20} color={colors.onSurfaceVariant} />}
            accessibilityLabel={translateKey(titleKey)}
            style={{ width: 40, height: 40, alignItems: "center" }}
            showCloseIcon
          />
        ) : null
      }
      renderItem={(item) => {
        if (item.committee) {
          const committee = item.committee;
          const isActive = committee.status === "ACTIVE";
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${committee.name}, ${i18n.t(
                translateKey(isActive ? en.common.active : en.common.inactive),
              )}, ${i18n.t(
                translateKey(en.edir.governance.effectiveFrom),
              )} ${dateLabel(committee.effectiveFrom)}`}
              onPress={() =>
                router.push({
                  pathname: "/edir/governance/committee/[committeeId]",
                  params: { committeeId: committee.committeeId },
                })
              }
              style={[
                styles.committeeCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.outlineVariant,
                },
              ]}
            >
              <View style={styles.committeeCardMain}>
                <View style={styles.committeeCardHeader}>
                  <Text
                    disableTranslation
                    numberOfLines={2}
                    style={[
                      styles.cardTitle,
                      styles.committeeName,
                      { color: colors.onSurface },
                    ]}
                  >
                    {committee.name}
                  </Text>
                  <Text
                    disableTranslation
                    style={[
                      styles.statusBadge,
                      {
                        backgroundColor: isActive
                          ? colors.primaryContainer
                          : colors.surfaceVariant,
                        color: isActive
                          ? colors.onPrimaryContainer
                          : colors.onSurfaceVariant,
                      },
                    ]}
                  >
                    {i18n.t(
                      translateKey(
                        isActive ? en.common.active : en.common.inactive,
                      ),
                    )}
                  </Text>
                </View>
                <View
                  style={[
                    styles.committeeDateRow,
                    { borderTopColor: colors.outlineVariant },
                  ]}
                >
                  <Text
                    disableTranslation
                    style={[
                      styles.cardSubtitle,
                      { color: colors.onSurfaceVariant },
                    ]}
                  >
                    {i18n.t(
                      translateKey(en.edir.governance.effectiveFrom),
                    )}
                  </Text>
                  <Text
                    disableTranslation
                    style={[styles.cardSubtitle, { color: colors.onSurface }]}
                  >
                    {dateLabel(committee.effectiveFrom)}
                  </Text>
                </View>
              </View>
              <View
                style={[
                  styles.committeeChevron,
                  { backgroundColor: colors.surfaceVariant },
                ]}
              >
                <ChevronRight size={17} color={colors.onSurfaceVariant} />
              </View>
            </Pressable>
          );
        }

        const holder = item.officeHolder;
        if (!holder) return null;
        const isActive = !holder.effectiveTo;
        return (
          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
              },
            ]}
          >
            <View style={styles.cardHeader}>
              <Text
                disableTranslation
                style={[styles.cardTitle, { color: colors.onSurface }]}
              >
                {holder.officeCode}
              </Text>
              <Text
                disableTranslation
                style={[
                  styles.cardSubtitle,
                  { color: colors.onSurfaceVariant },
                ]}
              >
                {`${holder.memberName}${holder.memberNumber ? ` · ${holder.memberNumber}` : ""}`}
              </Text>
            </View>
            <View style={styles.cardContent}>
              <InfoRow
                label={i18n.t(
                  translateKey(en.edir.governance.committeeOptional),
                )}
                value={
                  holder.committeeName ??
                  i18n.t(translateKey(en.edir.governance.noCommittee))
                }
              />
              <InfoRow
                label={i18n.t(translateKey(en.edir.governance.effectiveFrom))}
                value={dateLabel(holder.effectiveFrom)}
              />
              <InfoRow
                label={i18n.t(translateKey(en.edir.governance.effectiveTo))}
                value={dateLabel(holder.effectiveTo)}
              />
              {canManage && isActive ? (
                <View style={styles.actions}>
                  <Button
                    mode={buttonMode.TEXT}
                    onPress={() => openRecordForm(holder.assignmentId)}
                    disabled={Boolean(processingId)}
                    title={i18n.t(
                      translateKey(en.edir.governance.editOfficeHolder),
                    )}
                  />
                  <Button
                    mode={buttonMode.TEXT}
                    textColor={colors.error}
                    onPress={() => confirmEndOfficeHolder(holder)}
                    disabled={Boolean(processingId)}
                    loading={processingId === holder.assignmentId}
                    title={i18n.t(
                      translateKey(en.edir.governance.endAppointment2),
                    )}
                  />
                </View>
              ) : null}
            </View>
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  committeeCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    padding: 16,
  },
  committeeCardMain: { flex: 1, gap: 10 },
  committeeCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  committeeName: { flex: 1 },
  committeeDateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
  },
  committeeChevron: {
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 15,
  },
  cardHeader: { gap: 8 },
  statusBadge: {
    alignSelf: "flex-start",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  cardTitle: { fontSize: scale(16), fontFamily: "PlusJakartaSansSemiBold" },
  cardSubtitle: { fontSize: scale(12) },
  cardContent: { gap: scale(8), padding: scale(4) },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: scale(4),
  },
});
