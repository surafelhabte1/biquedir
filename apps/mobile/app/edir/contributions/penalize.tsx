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

function PenalizeContent({
  context,
  periodId,
}: {
  context: ContributionRouteContext;
  periodId: string;
}) {
  const invalidate = useInvalidateContributions(context.scope);
  const { periods, pending, latePenaltyAmount } = context.contributions.index;
  const period = periods.find((item) => item.id === periodId);
  const eligible = useMemo(
    () => period?.members.filter((item) => isPenaltyDue(item, pending)) ?? [],
    [pending, period],
  );

  if (context.actions.recordContributions !== true) {
    return (
      <FormRouteMessage
        header="Penalize unpaid members"
        title="Not allowed"
        description="You do not have permission to assign penalties."
      />
    );
  }
  if (!period || eligible.length === 0) {
    return (
      <FormRouteMessage
        header="Penalize unpaid members"
        title="No overdue unpaid members"
        description="There are no unpaid members eligible for a penalty in this contribution period."
      />
    );
  }
  if (!latePenaltyAmount || Number(latePenaltyAmount) <= 0) {
    return (
      <FormRouteMessage
        header="Penalize unpaid members"
        title="Penalty amount not set"
        description="Set the late contribution penalty in More → Amount settings → Penalties before assigning it."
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
    <ContributionRouteShell title="Penalize unpaid members" formHeader>
      {(context) => <PenalizeContent context={context} periodId={periodId ?? ""} />}
    </ContributionRouteShell>
  );
}
