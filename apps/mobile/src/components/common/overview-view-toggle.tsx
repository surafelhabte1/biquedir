import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import {
  useOverviewViewStore,
  type OverviewView,
} from "@/src/store/overview-view.store";
import { LayoutGrid, List } from "lucide-react-native";
import {
  LayoutAnimation,
  Platform,
  StyleSheet,
  UIManager,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";

if (Platform.OS === "android") {
  UIManager.setLayoutAnimationEnabledExperimental?.(true);
}

export function OverviewViewToggle({
  onHero = false,
}: {
  /** Renders for a primary-coloured hero band: no label, light-on-dark options. */
  onHero?: boolean;
} = {}) {
  const { colors } = useTheme();
  const selectedBg = onHero ? colors.surface : colors.primary;
  const iconColor = (selected: boolean) =>
    selected
      ? onHero
        ? colors.primary
        : colors.onPrimary
      : onHero
        ? colors.onPrimary
        : colors.onSurfaceVariant;
  const view = useOverviewViewStore((state) => state.view);
  const setView = useOverviewViewStore((state) => state.setView);
  const selectView = (nextView: OverviewView) => {
    if (nextView === view) return;
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setView(nextView);
  };

  return (
    <View style={onHero ? undefined : styles.row}>
      {onHero ? null : (
        <Text
          disableTranslation
          style={[styles.label, { color: colors.onSurfaceVariant }]}
        >
          {translateKey(en.common.view, "common.view")}
        </Text>
      )}
      <View
        style={[
          styles.container,
          onHero
            ? {
                backgroundColor: "rgba(255,255,255,0.16)",
                borderColor: "transparent",
              }
            : {
                backgroundColor: colors.surfaceVariant,
                borderColor: colors.outlineVariant,
              },
        ]}
      >
        <View style={styles.optionClip}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={translateKey(
              en.common.gridView,
              "common.gridView",
            )}
            accessibilityState={{ selected: view === "grid" }}
            hitSlop={{ top: 4, bottom: 4, left: 1, right: 1 }}
            onPress={() => selectView("grid")}
            style={[
              styles.option,
              view === "grid" ? { backgroundColor: selectedBg } : undefined,
            ]}
          >
            <LayoutGrid
              size={16}
              color={iconColor(view === "grid")}
            />
          </TouchableOpacity>
        </View>
        <View style={styles.optionClip}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={translateKey(
              en.common.listView,
              "common.listView",
            )}
            accessibilityState={{ selected: view === "list" }}
            hitSlop={{ top: 4, bottom: 4, left: 1, right: 1 }}
            onPress={() => selectView("list")}
            style={[
              styles.option,
              view === "list" ? { backgroundColor: selectedBg } : undefined,
            ]}
          >
            <List
              size={16}
              color={iconColor(view === "list")}
            />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  label: {
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansMedium",
  },
  container: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    padding: 3,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
  },
  option: {
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 7,
  },
  optionClip: {
    borderRadius: 7,
    overflow: "hidden",
  },
});
