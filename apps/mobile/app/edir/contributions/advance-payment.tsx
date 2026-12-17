import { FormRouteMessage } from "@/src/components/edir/contributions/contribution-route-shell";
import { AdvanceContributionForm } from "@/src/components/edir/contributions/advance-contribution-form";
import { ContributionRouteShell } from "@/src/components/edir/contributions/contribution-route-shell";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function AdvanceContributionRoute() {
  const header = translateKey(en.edir.contributions.collectInAdvance);
  return (
    <ContributionRouteShell title={header} formHeader>
      {(context) => {
        const index = context.contributions.index;
        if (
          context.actions.recordContributions !== true ||
          !index.nextContributionBlockedBySubscription ||
          !index.nextContributionDate ||
          !index.schedule
        ) {
          return (
            <FormRouteMessage
              header={header}
              title={translateKey(
                en.edir.contributions.advanceCollectionUnavailable,
              )}
              description={translateKey(
                en.edir.contributions.advanceCollectionNotAvailable,
              )}
            />
          );
        }

        const members = index.eligibleMembers.filter(
          (member) =>
            !index.advancePaymentMembershipIds.has(member.membershipId),
        );
        if (!members.length) {
          return (
            <FormRouteMessage
              header={header}
              title={translateKey(
                en.edir.contributions.noEligibleMembersForAdvance,
              )}
              description={translateKey(
                en.edir.contributions.allEligibleMembersHavePaidInAdvance,
              )}
            />
          );
        }

        return (
          <AdvanceContributionForm
            scope={context.scope}
            members={members}
            amount={index.schedule.amount}
            nextDate={index.nextContributionDate}
          />
        );
      }}
    </ContributionRouteShell>
  );
}
