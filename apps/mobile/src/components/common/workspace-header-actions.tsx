import { router } from "expo-router";
import { CalendarPlus, HandCoins, Plus, PlusCircle } from "lucide-react-native";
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
