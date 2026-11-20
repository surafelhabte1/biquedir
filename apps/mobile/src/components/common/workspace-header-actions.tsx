import { router } from "expo-router";
import {
  ArrowLeftRight,
  CalendarPlus,
  HandCoins,
  PlusCircle,
} from "lucide-react-native";
import type { ReactElement } from "react";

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
}: {
  selectedTab: string;
  color: string;
  onAddMember?: () => void;
  onScheduleMeeting?: () => void;
  onCollection?: () => void;
  onRecordMemberEvent?: () => void;
  onRecordFinancialEntry?: () => void;
}): WorkspaceHeaderAction[] {
  if (selectedTab === "overview") {
    return [
      {
        icon: <ArrowLeftRight size={20} color={color} />,
        onPress: () => router.replace("/contexts"),
        animated: false,
        accessibilityLabel: "Switch product",
      },
    ];
  }
  if (selectedTab === "members" && onAddMember) {
    return [
      {
        icon: <PlusCircle size={25} color={color} />,
        onPress: onAddMember,
        animated: false,
        accessibilityLabel: "Add member",
      },
    ];
  }
  if (selectedTab === "meetings" && onScheduleMeeting) {
    return [
      {
        icon: <CalendarPlus size={25} color={color} />,
        onPress: onScheduleMeeting,
        animated: false,
        accessibilityLabel: "Schedule meeting",
      },
    ];
  }

  if (selectedTab === "collection" && onCollection) {
    return [
      {
        icon: <HandCoins size={25} color={color} />,
        onPress: onCollection,
        animated: false,
        accessibilityLabel: "Collect contribution",
      },
    ];
  }

  if (selectedTab === "events-support" && onRecordMemberEvent) {
    return [
      {
        icon: <PlusCircle size={25} color={color} />,
        onPress: onRecordMemberEvent,
        animated: false,
        accessibilityLabel: "Record member event",
      },
    ];
  }

  if (selectedTab === "income-expense" && onRecordFinancialEntry) {
    return [
      {
        icon: <PlusCircle size={25} color={color} />,
        onPress: onRecordFinancialEntry,
        animated: false,
        accessibilityLabel: "Record income or expense",
      },
    ];
  }

  return [];
}
