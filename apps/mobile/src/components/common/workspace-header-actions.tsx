import { router } from "expo-router";
import {
  CalendarPlus,
  FileUp,
  HandCoins,
  Plus,
  PlusCircle,
  SlidersHorizontal,
} from "lucide-react-native";
import type { ReactElement } from "react";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { NotificationBellIcon } from "./notification-center";

type WorkspaceHeaderAction = {
  icon: ReactElement;
  onPress: () => void;
  animated: boolean;
  accessibilityLabel: string;
};

export function getWorkspaceHeaderActions({
  selectedTab,
  color,
  onAddMember,
  onScheduleMeeting,
  onCollection,
  onRecordMemberEvent,
  onRecordFinancialEntry,
  onAddBylaw,
  onAddPenaltyFee,
  onImportMembers,
  onFilterMeetings,
  tenantId,
}: {
  selectedTab: string;
  color: string;
  tenantId?: string;
  onAddMember?: () => void;
  onScheduleMeeting?: () => void;
  onCollection?: () => void;
  onRecordMemberEvent?: () => void;
  onRecordFinancialEntry?: () => void;
  onAddBylaw?: () => void;
  /** Contribution tab, while its Penalty fees section is showing. */
  onAddPenaltyFee?: () => void;
  /** EDIR members: header import (adding is a floating button there). */
  onImportMembers?: () => void;
  /** EDIR meetings: header filter (scheduling is a floating button there). */
  onFilterMeetings?: () => void;
}): WorkspaceHeaderAction[] {
  if (selectedTab === "overview" && tenantId) {
    return [
      {
        icon: <NotificationBellIcon tenantId={tenantId} color={color} />,
        onPress: () => router.push("/notifications"),
        animated: false,
        accessibilityLabel: translateKey(en.notifications.title),
      },
    ];
  }
  if (selectedTab === "members" && onImportMembers) {
    return [
      {
        icon: <FileUp size={22} color={color} />,
        onPress: onImportMembers,
        animated: false,
        accessibilityLabel: translateKey(
          en.edir.memberstsx.importHouseholdMembersFromXlsx,
        ),
      },
    ];
  }
  if (selectedTab === "members" && onAddMember) {
    return [
      {
        icon: <PlusCircle size={25} color={color} />,
        onPress: onAddMember,
        animated: false,
        accessibilityLabel: translateKey(en.members.addMember),
      },
    ];
  }
  if (selectedTab === "meetings" && onFilterMeetings) {
    return [
      {
        icon: <SlidersHorizontal size={22} color={color} />,
        onPress: onFilterMeetings,
        animated: false,
        accessibilityLabel: translateKey(en.edir.meeting.meetingFilters),
      },
    ];
  }
  if (selectedTab === "meetings" && onScheduleMeeting) {
    return [
      {
        icon: <CalendarPlus size={25} color={color} />,
        onPress: onScheduleMeeting,
        animated: false,
        accessibilityLabel: translateKey(en.workspace.scheduleMeeting),
      },
    ];
  }

  if (selectedTab === "collection" && onCollection) {
    return [
      {
        icon: <HandCoins size={25} color={color} />,
        onPress: onCollection,
        animated: false,
        accessibilityLabel: translateKey(en.workspace.collectContribution),
      },
    ];
  }

  if (selectedTab === "events-support" && onRecordMemberEvent) {
    return [
      {
        icon: <PlusCircle size={25} color={color} />,
        onPress: onRecordMemberEvent,
        animated: false,
        accessibilityLabel: translateKey(en.workspace.recordMemberEvent),
      },
    ];
  }

  if (selectedTab === "income-expense" && onRecordFinancialEntry) {
    return [
      {
        icon: <PlusCircle size={25} color={color} />,
        onPress: onRecordFinancialEntry,
        animated: false,
        accessibilityLabel: translateKey(
          en.edir.financialregister.recordIncomeOrExpense,
        ),
      },
    ];
  }

  if (selectedTab === "contribution" && onAddPenaltyFee) {
    return [
      {
        icon: <PlusCircle size={25} color={color} />,
        onPress: onAddPenaltyFee,
        animated: false,
        accessibilityLabel: translateKey(en.edir.addPenaltyFee),
      },
    ];
  }

  if (selectedTab === "bylaw" && onAddBylaw) {
    return [
      {
        icon: <Plus size={24} color={color} />,
        onPress: onAddBylaw,
        animated: false,
        accessibilityLabel: translateKey(en.bylaws.addArticle),
      },
    ];
  }

  return [];
}
