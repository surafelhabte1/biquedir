import { MemberPhoneLookupScreen } from "@/src/components/common/member-registration";
import { Pill } from "@/src/components/ui/design-kit";
import { Text } from "@/src/components/ui/text";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { resolveMember } from "../members-data";
import {
  resolvedName,
  toE164,
  type MemberResolution,
  type MembersScope,
} from "../types";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";
import { translateKey } from "@/i18n/translationUtil";

function localPhone(phone?: string | null) {
  const digits = (phone ?? "").replace(/\D/g, "");
  const local = digits.startsWith("251") ? digits.slice(3) : digits;
  return local ? `0${local.replace(/^0/, "")}` : "";
}

// Step one of adding a member: one account per person is keyed on their
// phone number, so first find out what that number already is.
export function PhoneLookupForm({
  scope,
  initialPhone,
  onResolved,
  onPhoneSearched,
  onCreate,
}: {
  scope: MembersScope;
  initialPhone: string;
  onResolved: (resolution: MemberResolution) => void;
  onPhoneSearched: (phoneDigits: string) => void;
  onCreate: (phoneDigits: string) => void;
}) {
  const { colors } = useTheme();
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<MemberResolution>();

  async function lookup(phoneDigits: string) {
    onPhoneSearched(phoneDigits);
    setChecking(true);
    try {
      setResult(await resolveMember(scope, toE164(phoneDigits)));
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setChecking(false);
    }
  }

  const found = result && result.status !== "NEW";
  const name = result ? resolvedName(result) : "";
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "?";
  const caption =
    result?.status === "ACCOUNT_ELSEWHERE"
      ? i18n.t(translateKey(en.equb.members.lookupAccountElsewhere))
      : i18n.t(translateKey(en.equb.members.lookupInOrganization));

  const results = result ? (
    <View style={styles.results}>
      <Text
        disableTranslation
        style={[styles.resultsLabel, { color: colors.onSurfaceVariant }]}
      >
        {i18n.t(translateKey(en.equb.members.results)).toUpperCase()}
      </Text>
      {found ? (
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.outlineVariant,
            },
          ]}
        >
          <View
            style={[
              styles.avatar,
              { backgroundColor: colors.primaryContainer },
            ]}
          >
            <Text
              disableTranslation
              style={[styles.initials, { color: colors.primary }]}
            >
              {initials}
            </Text>
          </View>
          <View style={styles.rowText}>
            <Text
              disableTranslation
              numberOfLines={1}
              style={[styles.name, { color: colors.onSurface }]}
            >
              {name}
            </Text>
            <Text
              disableTranslation
              numberOfLines={2}
              style={[styles.sub, { color: colors.onSurfaceVariant }]}
            >
              {[localPhone(result.user?.phone ?? result.phone), caption]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          </View>
          {result.alreadyEnrolled ? (
            <Pill
              label={i18n.t(translateKey(en.equb.members.alreadyInThisCycle))}
              tone="neutral"
            />
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={() => onResolved(result)}
              android_ripple={{ color: "rgba(8, 126, 164, 0.12)" }}
              style={[styles.select, { borderColor: colors.outline }]}
            >
              <Text
                disableTranslation
                style={[styles.selectText, { color: colors.onSurface }]}
              >
                {i18n.t(translateKey(en.common.select))}
              </Text>
            </Pressable>
          )}
        </View>
      ) : (
        <View
          style={[
            styles.card,
            styles.emptyCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.outlineVariant,
            },
          ]}
        >
          <Text
            disableTranslation
            style={[styles.sub, { color: colors.onSurfaceVariant }]}
          >
            {i18n.t(translateKey(en.equb.members.lookupNoMatch))}
          </Text>
        </View>
      )}
    </View>
  ) : null;

  return (
    <MemberPhoneLookupScreen
      canSearch
      canCreate
      loading={checking}
      initialPhone={initialPhone}
      onSearch={(phoneDigits) => void lookup(phoneDigits)}
      onPhoneChange={() => setResult(undefined)}
      onCreate={onCreate}
      results={results}
    />
  );
}

const styles = StyleSheet.create({
  results: { gap: 8 },
  resultsLabel: {
    fontSize: scale(10),
    letterSpacing: 1,
    fontFamily: "PlusJakartaSansBold",
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
  },
  emptyCard: { justifyContent: "center" },
  avatar: {
    width: scale(38),
    height: scale(38),
    borderRadius: scale(19),
    alignItems: "center",
    justifyContent: "center",
  },
  initials: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansBold",
  },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  name: {
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  sub: { fontSize: scale(10.5), lineHeight: scale(15) },
  select: {
    borderWidth: 1,
    borderRadius: 99,
    paddingHorizontal: 16,
    paddingVertical: 7,
    overflow: "hidden",
  },
  selectText: {
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
});
