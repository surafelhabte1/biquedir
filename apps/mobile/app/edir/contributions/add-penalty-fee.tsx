import {
  ContributionRouteShell,
  FormRouteMessage,
  type ContributionRouteContext,
} from "@/src/components/edir/contributions/contribution-route-shell";
import { AddPenaltyFeeForm } from "@/src/components/edir/contributions/add-penalty-fee-form";
import { useInvalidateContributions } from "@/src/components/edir/contributions/contribution-data";
import { router } from "expo-router";

function AddPenaltyFeeContent({ context }: { context: ContributionRouteContext }) {
  const invalidate = useInvalidateContributions(context.scope);
  const { members, obligationAmounts, customObligationAmounts } =
    context.contributions.index;

  if (context.actions.recordContributions !== true) {
    return (
      <FormRouteMessage
        header="Add Penalty Fee"
        title="Not allowed"
        description="You do not have permission to record Penalty Fees."
      />
    );
  }
  if (members.length === 0) {
    return (
      <FormRouteMessage
        header="Add Penalty Fee"
        title="No active members"
        description="Register active members before recording a Penalty Fee."
      />
    );
  }

  return (
    <AddPenaltyFeeForm
      scope={context.scope}
      members={members}
      obligationAmounts={obligationAmounts}
      customObligationAmounts={customObligationAmounts}
      onDone={async () => {
        await invalidate();
        router.back();
      }}
    />
  );
}

export default function EdirAddPenaltyFeeRoute() {
  return (
    <ContributionRouteShell title="Add Penalty Fee" formHeader>
      {(context) => <AddPenaltyFeeContent context={context} />}
    </ContributionRouteShell>
  );
}
