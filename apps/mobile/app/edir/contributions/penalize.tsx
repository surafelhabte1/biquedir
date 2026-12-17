import {
  ContributionRouteShell,
  FormRouteMessage,
  type ContributionRouteContext,
} from "@/src/components/edir/contributions/contribution-route-shell";
import { useInvalidateContributions } from "@/src/components/edir/contributions/contribution-data";
import { PenalizeMembersForm } from "@/src/components/edir/contributions/penalize-members-form";
import { isPenaltyDue } from "@/src/components/edir/contributions/types";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

function PenalizeContent({
  context,
  periodId,
}: {
  context: ContributionRouteContext;
  periodId: string;
}) {
  const invalidate = useInvalidateContributions(context.scope);
  const { periods, pending, obligations, latePenaltyAmount } =
    context.contributions.index;
  const period = periods.find((item) => item.id === periodId);
  const eligible = useMemo(
    () =>
      period?.members.filter((item) =>
        isPenaltyDue(item, pending, obligations),
      ) ?? [],
    [obligations, pending, period],
  );

  if (context.actions.recordContributions !== true) {
    return (
      <FormRouteMessage
        header={translateKey(en.edir.contributions.penalizeUnpaidMembers)}
        title={translateKey(en.common.notAllowed)}
        description={translateKey(en.edir.youDoNotHavePermissionToAssignPenalties)}
      />
    );
  }
  if (!period || eligible.length === 0) {
    return (
      <FormRouteMessage
        header={translateKey(en.edir.contributions.penalizeUnpaidMembers)}
        title={translateKey(en.edir.contributions.noOverdueUnpaidMembers)}
        description={translateKey(en.edir.thereAreNoUnpaidMembersEligibleForAPenaltyInThisContributionPeriod)}
      />
    );
  }
  if (!latePenaltyAmount || Number(latePenaltyAmount) <= 0) {
    return (
      <FormRouteMessage
        header={translateKey(en.edir.contributions.penalizeUnpaidMembers)}
        title={translateKey(en.edir.penaltyAmountNotSet)}
        description={translateKey(en.edir.setTheLateContributionPenaltyInMoreAmountSettingsPenaltiesBeforeAssigningIt)}
      />
    );
  }

  return (
    <PenalizeMembersForm
      scope={context.scope}
      period={period}
      eligible={eligible}
      penaltyAmount={latePenaltyAmount}
      onDone={async () => {
        await invalidate();
        router.back();
      }}
    />
  );
}

export default function EdirPenalizeContributionRoute() {
  const { periodId } = useLocalSearchParams<{ periodId: string }>();
  return (
    <ContributionRouteShell title={translateKey(en.edir.contributions.penalizeUnpaidMembers)} formHeader>
      {(context) => <PenalizeContent context={context} periodId={periodId ?? ""} />}
    </ContributionRouteShell>
  );
}
