import { useCallback, useEffect, type ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { TabScreen, Tabs, TabsProvider, useTabNavigation } from "react-native-paper-tabs";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";
import { translateKey } from "@/i18n/translationUtil";

export type MeetingTab = "details" | "attendance";

export function MeetingTabs({ value, onChange, details, attendance }: { value: MeetingTab; onChange: (value: MeetingTab) => void; details: ReactNode; attendance: ReactNode }) {
  const defaultIndex = value === "details" ? 0 : 1;
  const onChangeIndex = useCallback((index: number) => onChange(index === 0 ? "details" : "attendance"), [onChange]);
  return <TabsProvider defaultIndex={defaultIndex} onChangeIndex={onChangeIndex}><MeetingTabScreens value={value} details={details} attendance={attendance} /></TabsProvider>;
}

function MeetingTabScreens({ value, details, attendance }: { value: MeetingTab; details: ReactNode; attendance: ReactNode }) {
  const { colors } = useTheme();
  const navigate = useTabNavigation();
  useEffect(() => { navigate(value === "details" ? 0 : 1); }, [navigate, value]);
  return <Tabs uppercase={false} style={{ backgroundColor: colors.surfaceVariant, borderRadius: 12, overflow: "hidden" }} tabHeaderStyle={{ marginHorizontal: 16, marginTop: 12 }} tabLabelStyle={{ letterSpacing: 0 }} mode="fixed">
    <TabScreen label={i18n.t(translateKey(en.common.details))}><View style={{ flex: 1 }}>{details}</View></TabScreen>
    <TabScreen label={i18n.t(translateKey(en.edir.meeting.attendance))}><View style={{ flex: 1 }}>{attendance}</View></TabScreen>
  </Tabs>;
}
