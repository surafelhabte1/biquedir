import { MemberAvatar } from "@/src/components/common/member-avatar";
import { Pill, statusTone } from "@/src/components/ui/design-kit";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { ChevronRight } from "lucide-react-native";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";

/** Member row used by the EQUB members and import screens. */
export function EqubMemberCard({
  name,
  tenantId,
  avatarUri,
  badge,
  details,
  role,
  status,
  selected = false,
  onPress,
  containerStyle,
}: {
  name: string;
  tenantId?: string;
  avatarUri?: string | null;
  /** Short tag beside the name, such as the position number. */
  badge?: string;
  details: string;
  role?: string;
  status?: string;
  selected?: boolean;
  onPress?: () => void;
  containerStyle?: StyleProp<ViewStyle>;
}) {
  // Solid blue initials when there is no photo, like the round screen.
  const { colors, dark } = useTheme();
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "?";
  const content = (
    <>
      {tenantId && avatarUri ? (
        <MemberAvatar
          name={name}
          tenantId={tenantId}
          avatarUri={avatarUri}
          size={44}
        />
      ) : (
        <View
          style={[
            styles.avatar,
            { backgroundColor: dark ? "#2B6CB0" : "#5691E8" },
          ]}
        >
          <Text
            disableTranslation
            style={[styles.initials, { color: "#FFFFFF" }]}
          >
            {initials}
          </Text>
        </View>
      )}
      <View style={styles.body}>
        <View style={styles.nameRow}>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[styles.name, { color: colors.onSurface }]}
          >
            {name}
          </Text>
          {badge ? (
            <View
              style={[
                styles.badge,
                { backgroundColor: colors.secondaryContainer },
              ]}
            >
              <Text
                disableTranslation
                style={[styles.badgeText, { color: colors.secondary }]}
              >
                {badge}
              </Text>
            </View>
          ) : null}
        </View>
        <Text
          disableTranslation
          numberOfLines={2}
          style={[styles.details, { color: colors.onSurfaceVariant }]}
        >
          {details}
        </Text>
        {role || status ? (
          <View style={styles.pills}>
            {status ? <Pill label={status} tone={statusTone(status)} /> : null}
            {role ? <Pill label={role} tone="primary" /> : null}
          </View>
        ) : null}
      </View>
      {onPress ? (
        <ChevronRight size={18} color={colors.onSurfaceVariant} />
      ) : null}
    </>
  );
  const style = [
    styles.card,
    {
      backgroundColor: selected ? colors.secondaryContainer : colors.surface,
      borderColor: selected ? colors.primary : colors.outlineVariant,
    },
    containerStyle,
  ];
  return onPress ? (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={style}
    >
      {content}
    </TouchableOpacity>
  ) : (
    <View style={style}>{content}</View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  initials: {
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansBold",
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  name: {
    flexShrink: 1,
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  badge: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  badgeText: {
    fontSize: scale(9.5),
    fontFamily: "PlusJakartaSansBold",
  },
  details: {
    fontSize: scale(10.5),
    lineHeight: scale(15),
  },
  pills: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 3,
  },
});
