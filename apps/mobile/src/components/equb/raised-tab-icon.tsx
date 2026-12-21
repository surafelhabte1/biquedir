import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import type { LucideIcon } from "lucide-react-native";
import { Platform, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const SIZE = 58;
// Lift the circle above the bar while keeping it clear of the tab label.
const BOTTOM = 40;

/**
 * Empty slot for the tab whose icon is drawn by RaisedTabButton. Android clips
 * a tab icon to the bar, so the raised circle cannot live inside the bar itself.
 */
export function RaisedTabPlaceholder() {
  return <View style={{ width: 24, height: 24 }} />;
}

/**
 * The raised, shadowed circle drawn over the bar for one standout tab. Render it
 * as a sibling after the BottomNavigation, inside a container that fills the screen.
 */
export function RaisedTabButton({
  icon: Icon,
  label,
  focused,
  onPress,
  centerPercent,
}: {
  icon: LucideIcon;
  label: string;
  focused: boolean;
  onPress: () => void;
  centerPercent?: number;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.overlay,
        { bottom: insets.bottom + BOTTOM },
        centerPercent === undefined
          ? styles.centeredOverlay
          : {
              left: `${centerPercent}%`,
              width: SIZE,
              marginLeft: -SIZE / 2,
            },
      ]}
    >
      <TouchableOpacity
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected: focused }}
        onPress={onPress}
        style={[
          styles.circle,
          {
            backgroundColor: colors.primary,
            borderColor: colors.surface,
            transform: [{ scale: focused ? 1.05 : 1 }],
          },
        ]}
      >
        <Icon size={26} color={colors.onPrimary} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: "absolute",
    alignItems: "center",
  },
  centeredOverlay: {
    left: 0,
    right: 0,
  },
  circle: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 4,
    alignItems: "center",
    justifyContent: "center",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.25,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 4 },
      },
      default: { elevation: 8 },
    }),
  },
});
