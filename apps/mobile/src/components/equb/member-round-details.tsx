import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { Index as Header } from "@/src/components/common/header";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Banner, Pill, type Tone } from "@/src/components/ui/design-kit";
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import { useUserStore } from "@/src/store/auth.store";
import { getErrorMessage } from "@/src/utils/error-message";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import {
  memberMoney,
  type MemberPayoutDetails,
  type MemberSavingCycle,
} from "./member-overview";
import { LoadingWorkspace, WorkspaceMessage } from "./workspace-shared";

const tr = (key: string, opts?: Record<string, unknown>) =>
  i18n.t(translateKey(key), opts);

function formatPayoutDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium" }).format(
        date,
      );
}

function roundStatusLabel(status: string) {
  const statusKeys: Record<string, string> = {
    SELECTED: en.equb.memberOverview.roundSelected,
    AUTHORIZED: en.equb.memberOverview.roundAuthorized,
    FULFILLED: en.equb.memberOverview.payoutPaid,
    PARTIALLY_PAID: en.equb.memberOverview.payoutPartiallyPaid,
    ORDER_ASSIGNED: en.equb.memberOverview.orderAssigned,
  };
  const key = statusKeys[status];
  return key ? tr(key) : status.replaceAll("_", " ");
}

function payoutStatus(status: MemberPayoutDetails["payoutStatus"]): {
  label: string;
  tone: Tone;
} {
  if (status === "PAID") {
    return { label: tr(en.equb.memberOverview.payoutPaid), tone: "success" };
  }
  if (status === "PARTIALLY_PAID") {
    return {
      label: tr(en.equb.memberOverview.payoutPartiallyPaid),
      tone: "warning",
    };
  }
  return { label: tr(en.equb.memberOverview.payoutPending), tone: "primary" };
}

function paymentMethodLabel(method: string) {
  if (method === "CASH") return tr(en.common.cash);
  if (method === "MOBILE_TRANSFER") {
    return tr(en.equb.memberOverview.mobileTransfer);
  }
  if (method === "BRANCH_TRANSFER") {
    return tr(en.equb.memberOverview.branchTransfer);
  }
  return method.replaceAll("_", " ");
}

const DASH = "—";

/** Round and payout details of one of the member's positions. */
export function MemberRoundDetailsScreen({
  tenantId,
  participationId,
}: {
  tenantId: string;
  participationId: string;
}) {
  const { colors } = useTheme();
  const userId = useUserStore((state) => state.userData.id);
  // Same query as the member overview, so the screen opens from cache.
  const query = useQuery({
    queryKey: ["equb-member-savings", userId, tenantId],
    queryFn: () =>
      apiRequest<{ cycles: MemberSavingCycle[] }>(
        `/api/member-portal/${encodeURIComponent(tenantId)}/EQUB/savings`,
      ),
    enabled: Boolean(tenantId && userId),
    retry: false,
  });
  const position = query.data?.cycles.find(
    (cycle) => cycle.cycleParticipationId === participationId,
  );
  const details = position?.roundDetails;
  const title = details
    ? tr(en.equb.memberOverview.roundDetailsTitle, { number: details.roundNo })
    : tr(en.equb.memberOverview.detailsTitle);

  let body: ReactNode;
  if (query.isLoading) {
    body = <LoadingWorkspace />;
  } else if (!position || !details) {
    body = (
      <WorkspaceMessage
        title={translateKey(en.equb.memberOverview.overviewUnavailable)}
        description={getErrorMessage(
          query.error,
          translateKey(en.equb.memberOverview.couldNotLoadOverview),
        )}
        action={
          <Button
            title={translateKey(en.common.tryAgain)}
            onPress={() => void query.refetch()}
            loading={query.isFetching}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        }
      />
    );
  } else {
    const currency = position.currency;
    const status = payoutStatus(details.payoutStatus);
    const deductions = Number(details.deductionsAmount);
    body = (
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
      >
        <DetailCard
          title={tr(en.equb.memberOverview.roundDetails)}
          aside={<Pill label={status.label} tone={status.tone} />}
        >
          <Row
            first
            label={tr(en.equb.memberOverview.position)}
            value={`#${details.positionNo}`}
          />
          <Row
            label={tr(en.equb.memberOverview.acquisitionMethod)}
            value={tr(
              details.acquisitionMethod === "PURCHASED"
                ? en.equb.memberOverview.purchased
                : en.equb.memberOverview.normalSelection,
            )}
          />
          <Row
            label={tr(en.equb.memberOverview.purchaseAmount)}
            value={
              details.purchaseAmount !== null
                ? memberMoney(details.purchaseAmount, currency)
                : DASH
            }
          />
          <Row
            label={tr(en.equb.memberOverview.scheduledDate)}
            value={
              details.scheduledDate
                ? formatPayoutDate(details.scheduledDate)
                : DASH
            }
          />
          <Row
            label={tr(en.equb.memberOverview.roundStatus)}
            value={
              <Pill
                label={roundStatusLabel(details.roundStatus)}
                tone="neutral"
              />
            }
          />
        </DetailCard>

        <DetailCard title={tr(en.equb.memberOverview.payoutDetails)}>
          <Row
            first
            label={tr(en.equb.memberOverview.expectedPayout)}
            value={memberMoney(details.expectedPayoutAmount, currency)}
          />
          <Row
            label={tr(en.equb.memberOverview.deductions)}
            value={
              deductions > 0
                ? `−${memberMoney(details.deductionsAmount, currency)}`
                : DASH
            }
            valueColor={deductions > 0 ? colors.error : undefined}
          />
          <Row
            label={tr(en.equb.memberOverview.netPayout)}
            value={memberMoney(details.netPayoutAmount, currency)}
            valueColor={colors.primary}
            emphasis
          />
          <View
            style={[styles.divider, { backgroundColor: colors.outlineVariant }]}
          />
          <Row
            first
            label={tr(en.equb.memberOverview.paymentDate)}
            value={
              details.paymentDate ? formatPayoutDate(details.paymentDate) : DASH
            }
          />
          <Row
            label={tr(en.equb.memberOverview.paymentMethod)}
            value={
              details.paymentMethod
                ? paymentMethodLabel(details.paymentMethod)
                : DASH
            }
          />
          <Row
            label={tr(en.equb.memberOverview.transactionReference)}
            value={details.transactionReference || DASH}
          />
        </DetailCard>

        {details.payoutStatus !== "PAID" ? (
          <Banner message={tr(en.equb.memberOverview.payoutDetailsFillHint)} />
        ) : null}
      </ScrollView>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header title={title} />
      {body}
    </View>
  );
}

function DetailCard({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <View style={styles.cardHead}>
        <Text
          disableTranslation
          style={[styles.cardTitle, { color: colors.onSurface }]}
        >
          {title}
        </Text>
        {aside}
      </View>
      {children}
    </View>
  );
}

function Row({
  label,
  value,
  first,
  valueColor,
  emphasis,
}: {
  label: string;
  value: ReactNode;
  first?: boolean;
  valueColor?: string;
  emphasis?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.row,
        !first && {
          borderTopWidth: 1,
          borderStyle: "dashed",
          borderTopColor: colors.outlineVariant,
        },
      ]}
    >
      <Text
        disableTranslation
        style={[styles.label, { color: colors.onSurfaceVariant }]}
      >
        {label}
      </Text>
      {typeof value === "string" ? (
        <Text
          disableTranslation
          style={[
            emphasis ? styles.valueEmphasis : styles.value,
            { color: valueColor ?? colors.onSurface },
          ]}
        >
          {value}
        </Text>
      ) : (
        value
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 12, gap: 8, paddingBottom: 24 },
  card: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 4,
  },
  cardHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 2,
  },
  cardTitle: { fontSize: scale(14), fontFamily: "PlusJakartaSansBold" },
  row: {
    minHeight: 38,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 8,
  },
  label: { flexShrink: 1, fontSize: scale(12) },
  value: {
    flexShrink: 1,
    textAlign: "right",
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansBold",
  },
  valueEmphasis: {
    flexShrink: 1,
    textAlign: "right",
    fontSize: scale(16),
    fontFamily: "PlusJakartaSansBold",
  },
  divider: { height: 1, marginVertical: 4 },
});
