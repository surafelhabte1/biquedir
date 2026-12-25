import i18n from "@/i18n";
import { ArrowLeft, Repeat } from "lucide-react-native";
import { PenaltyMemberSelectionScreen } from "@/src/components/edir/contributions/penalty-member-selection-screen";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { FormSummaryCard } from "@/src/components/ui/design-kit";
import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import { apiRequest } from "@/src/services/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import type { PayoutDetail } from "../../../../../../packages/contracts/src/equb";
import { useRef, useState } from "react";
import { Dimensions, StyleSheet, View } from "react-native";
import { IconButton, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { LoadingWorkspace, WorkspaceMessage } from "../workspace-shared";
import { BuyerSheetSelect } from "./buyer-sheet-select";
import {
  payoutBasePath,
  payoutRecordsQueryKey,
  type PayoutScope,
} from "./payout-data";
import { z } from "zod";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type AvailablePositions = {
  seller?: { positionNumber: number; personName: string };
  positions: Array<{
    positionNumber: number;
    personName: string;
    coMemberNames?: string[];
  }>;
};

export type SellTurnValues = {
  targetPosition: string;
  buyAmount: string;
};

const schema = z.object({
  targetPosition: z
    .string()
    .regex(/^[1-9]\d*$/, translateKey(en.equb.payouts.chooseABuyerPosition)),
  buyAmount: z
    .string()
    .regex(
      /^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/,
      translateKey(en.equb.payouts.enterAValidSaleAmount),
    )
    .refine(
      (value) => Number(value) > 0,
      translateKey(en.edir.contributions.enterAnAmountGreaterThanZero),
    ),
});

export function PayoutSellTurnForm({
  scope,
  detail,
  initialValues,
  onReopen,
  onCancel,
  onSaved,
}: {
  scope: PayoutScope;
  detail: PayoutDetail;
  /** Values to restore when the form comes back from the buyer sheet. */
  initialValues?: SellTurnValues;
  /** Reopens this form in the app sheet with the given values. */
  onReopen: (values: SellTurnValues) => void;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { colors } = useTheme();
  const valuesRef = useRef<SellTurnValues>(
    initialValues ?? { targetPosition: "", buyAmount: "" },
  );
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const base = payoutBasePath(scope);
  const query = useQuery({
    queryKey: [
      "equb-payout-available-positions",
      scope.tenantId,
      scope.workspaceId,
      scope.cycleId,
      detail.period,
    ],
    queryFn: () =>
      apiRequest<AvailablePositions>(
        `${base}/payouts/available-positions?round=${detail.period}`,
      ),
    retry: false,
  });

  async function save(values: SellTurnValues) {
    setSaving(true);
    try {
      await apiRequest(`${base}/payouts/sell-turn`, {
        method: "POST",
        data: {
          round: detail.period,
          targetPosition: Number(values.targetPosition),
          buyAmount: values.buyAmount,
        },
      });
      await queryClient.invalidateQueries({
        queryKey: payoutRecordsQueryKey(scope),
      });
      Toast.show({
        type: "success",
        text1: translateKey(en.equb.payouts.turnSold),
      });
      onSaved();
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(en.equb.payouts.couldNotSellTurn),
        text2: getErrorMessage(
          error,
          translateKey(
            en.edir.governance.pleaseTryAgain,
            "edir.governance.pleaseTryAgain",
          ),
        ),
      });
    } finally {
      setSaving(false);
    }
  }

  if (query.isLoading)
    return (
      <LoadingWorkspace
        label={translateKey(en.equb.payouts.loadingEligibleBuyers)}
      />
    );
  if (query.error) {
    return (
      <WorkspaceMessage
        title={translateKey(en.equb.payouts.eligibleBuyersUnavailable)}
        description={translateKey(
          en.equb.payouts
            .weCouldNotLoadEligiblePositionsCheckYourConnectionAndTryAgain,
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
  }

  const available = query.data ?? { positions: [] };
  if (!available.seller || !available.positions.length) {
    return (
      <WorkspaceMessage
        title={available.seller ? "No eligible buyers" : "Winner unavailable"}
        description={
          available.seller
            ? "No position has paid this round and is still waiting for a turn."
            : "Confirm the round's winner before selling the turn."
        }
      />
    );
  }

  const buyerOptions = available.positions.map((position) => ({
    value: String(position.positionNumber),
    positionNumber: position.positionNumber,
    name: [position.personName, ...(position.coMemberNames ?? [])].join(", "),
  }));

  // Swap the app sheet to the buyer list; Back or a pick swaps it back to
  // this form with what was entered.
  function openBuyerSheet() {
    const back = (targetPosition?: string) =>
      onReopen({
        ...valuesRef.current,
        ...(targetPosition ? { targetPosition } : {}),
      });
    useBottomSheetStore.getState().openBottomSheet({
      title: (
        <View style={sheetStyles.titleRow}>
          <IconButton
            accessibilityLabel={i18n.t(translateKey(en.equb.payout.back))}
            icon={({ size, color }) => <ArrowLeft size={size} color={color} />}
            size={18}
            onPress={() => back()}
            style={sheetStyles.back}
          />
          <Text
            disableTranslation
            style={[sheetStyles.title, { color: colors.onSurface }]}
          >
            {translateKey(en.equb.payouts.selectBuyer)}
          </Text>
        </View>
      ),
      snapPoints: "auto",
      scrollableContent: false,
      showCloseIcon: true,
      containerStyle: {
        header: { paddingHorizontal: 10 },
        body: { paddingHorizontal: 10 },
      },
      children: (
        <PenaltyMemberSelectionScreen
          embedded
          singleSelect
          listMaxHeight={Dimensions.get("window").height * 0.5}
          members={buyerOptions.map((option) => ({
            membershipId: option.value,
            memberNumber: String(option.positionNumber),
            memberName: option.name,
          }))}
          selectedMembershipIds={
            valuesRef.current.targetPosition
              ? [valuesRef.current.targetPosition]
              : []
          }
          confirmButtonLabel={translateKey(en.common.select)}
          onConfirm={(ids) => back(ids[0])}
        />
      ),
    });
  }

  const fields: FieldConfig<SellTurnValues>[] = [
    {
      name: "targetPosition",
      element: BuyerSheetSelect,
      props: {
        label: translateKey(en.equb.payouts.toBuyer),
        placeholder: translateKey(en.equb.payouts.selectBuyer),
        options: buyerOptions,
        onOpen: openBuyerSheet,
      },
    },
    {
      name: "buyAmount",
      element: TextInput,
      props: {
        label: i18n.t(translateKey(en.equb.saleAmountValue), {
          value0: detail.currency,
        }),
        mode: textInputMode.OUTLINE,
        keyboardType: "decimal-pad",
      },
    },
  ];

  return (
    <FormWrapper<SellTurnValues>
      headerTitle={i18n.t(translateKey(en.equb.sellTurnRoundValue), {
        value0: detail.period,
      })}
      headerShown={false}
      defaultValues={valuesRef.current}
      onValuesChange={(values) => {
        valuesRef.current = {
          targetPosition: values.targetPosition ?? "",
          buyAmount: values.buyAmount ?? "",
        };
      }}
      schema={schema}
      fields={fields}
      topElement={
        <FormSummaryCard
          icon={Repeat}
          label={translateKey(en.equb.payouts.fromWinner)}
          title={`#${available.seller.positionNumber} · ${available.seller.personName}`}
        />
      }
      buttonTitle={translateKey(en.equb.draw.confirmSale)}
      cancelButtonTitle={translateKey(en.common.cancel, "common.cancel")}
      onCancel={onCancel}
      submitButtonPosition="footer"
      loading={saving}
      disabled={saving}
      onSubmit={(values) => void save(values)}
      onSuccess={() => {}}
      onError={() => {}}
    />
  );
}

const sheetStyles = StyleSheet.create({
  titleRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  back: { margin: 0, marginLeft: -6 },
  title: { fontSize: scale(14), fontFamily: "PlusJakartaSansBold" },
});
