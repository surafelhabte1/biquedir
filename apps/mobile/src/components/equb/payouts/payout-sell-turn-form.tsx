import i18n from "@/i18n";
import { StaticSelect } from "@/src/components/common/static-select";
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
import { useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { LoadingWorkspace, WorkspaceMessage } from "../workspace-shared";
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

type SellTurnValues = {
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
  onCancel,
  onSaved,
}: {
  scope: PayoutScope;
  detail: PayoutDetail;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { colors } = useTheme();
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

  const fields: FieldConfig<SellTurnValues>[] = [
    {
      name: "targetPosition",
      element: StaticSelect,
      props: {
        label: translateKey(en.equb.payouts.toBuyer),
        placeholder: translateKey(en.equb.payouts.selectBuyer),
        menuSearch: {
          placeholder: translateKey(en.equb.payouts.searchEligibleBuyers),
          filterKey: "title",
          emptyText: translateKey(en.equb.payouts.noEligiblePositionsMatch),
        },
        options: available.positions.map((position) => ({
          value: String(position.positionNumber),
          label: `#${position.positionNumber} · ${[
            position.personName,
            ...(position.coMemberNames ?? []),
          ].join(", ")}`,
        })),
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
      defaultValues={{ targetPosition: "", buyAmount: "" }}
      schema={schema}
      fields={fields}
      topElement={
        <View style={{ gap: 5 }}>
          <Text
            disableTranslation
            style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}
          >
            {translateKey(en.equb.payouts.fromWinner)}
          </Text>
          <Text
            disableTranslation
            style={{
              fontSize: scale(13),
              fontFamily: "PlusJakartaSansSemiBold",
            }}
          >
            #{available.seller.positionNumber} · {available.seller.personName}
          </Text>
        </View>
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
