import { router } from "expo-router";
import {
  ArrowLeftRight,
  CalendarPlus,
  HandCoins,
  PlusCircle,
} from "lucide-react-native";
import type { ReactElement } from "react";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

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
  canSwitchProduct = true,
}: {
  selectedTab: string;
  color: string;
  onAddMember?: () => void;
  onScheduleMeeting?: () => void;
  onCollection?: () => void;
  onRecordMemberEvent?: () => void;
  onRecordFinancialEntry?: () => void;
  canSwitchProduct?: boolean;
}): WorkspaceHeaderAction[] {
  if (selectedTab === "overview" && canSwitchProduct) {
    return [
      {
        icon: <ArrowLeftRight size={20} color={color} />,
        onPress: () =>
          router.push({ pathname: "/contexts", params: { from: "workspace" } }),
        animated: false,
        accessibilityLabel: translateKey(en.workspace.switchProduct),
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
        accessibilityLabel: translateKey(en.workspace.recordIncomeOrExpense),
      },
    ];
  }

  return [];
}
