import Button, { buttonMode } from "@/src/components/ui/button";
import { apiRequest } from "@/src/services/api";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import type { ReactElement } from "react";
import type {
  EqubCycle,
  EqubCollectionRounds,
  EqubRoundMemberRow,
} from "../../../../../../packages/contracts/src/equb/index";
import { useTenantStore } from "@/src/store/tenant.store";
import { CollectionMemberDetails } from "./collection-member-details";
import { CollectionRoundDetails } from "./collection-round-details";
import {
  actionsForCycleContext,
  loadEqubWorkspace,
  workspacePath,
} from "../workspace-data";
import { isFinishedCycle } from "../setup/types";
import { LoadingWorkspace, WorkspaceMessage } from "../workspace-shared";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

type RouteParams = {
  tenantId?: string | string[];
  workspaceId?: string | string[];
  cycleId?: string | string[];
  roundNo?: string | string[];
  userId?: string | string[];
};

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function useCollectionRouteData() {
  const params = useLocalSearchParams<RouteParams>();
  const tenantId = firstParam(params.tenantId);
  const workspaceId = firstParam(params.workspaceId);
  const cycleId = firstParam(params.cycleId);
  const roundNoText = firstParam(params.roundNo);
  const userId = firstParam(params.userId);
  const historicalCycle = useTenantStore((state) => state.historicalCycle);
  const roundNo = Number(roundNoText);
  const validParams =
    Boolean(tenantId && workspaceId && cycleId) &&
    Number.isSafeInteger(roundNo) &&
    roundNo > 0;
  const workspaceQuery = useQuery({
    queryKey: ["equb-workspace", tenantId, historicalCycle?.cycleId],
    queryFn: () => loadEqubWorkspace(tenantId!, historicalCycle),
    enabled: Boolean(tenantId),
    retry: false,
  });
  const cycleQuery = useQuery({
    queryKey: ["equb-cycle", tenantId, workspaceId, cycleId],
    queryFn: () =>
      apiRequest<EqubCycle>(
        `${workspacePath(tenantId!, workspaceId!)}/cycles/${encodeURIComponent(cycleId!)}`,
      ),
    enabled: validParams,
    retry: false,
  });
  const collectionQuery = useQuery({
    queryKey: ["equb-collection", tenantId, workspaceId, cycleId],
    queryFn: () =>
      apiRequest<EqubCollectionRounds>(
        `${workspacePath(tenantId!, workspaceId!)}/cycles/${encodeURIComponent(cycleId!)}/savings/rounds`,
      ),
    enabled: validParams,
    retry: false,
  });

  return {
    tenantId,
    workspaceId,
    cycleId,
    roundNo,
    userId,
    validParams,
    workspaceQuery,
    cycleQuery,
    collectionQuery,
    round: collectionQuery.data?.rounds.find(
      (round) => round.roundNo === roundNo,
    ),
  };
}

function collectionRouteStatus(
  route: ReturnType<typeof useCollectionRouteData>,
): ReactElement | null {
  if (!route.validParams) {
    return (
      <WorkspaceMessage
        title={translateKey(en.equb.collection.collectionPageUnavailable)}
        description={translateKey(
          en.equb.collection.theCollectionPageLinkIsMissingRequiredInformation,
        )}
        action={
          <Button
            title={translateKey(en.equb.payout.back, "equb.payout.back")}
            onPress={() => router.back()}
            mode={buttonMode.OUTLINE}
            tranparent
          />
        }
      />
    );
  }
  if (
    route.workspaceQuery.isLoading ||
    route.cycleQuery.isLoading ||
    route.collectionQuery.isLoading
  ) {
    return <LoadingWorkspace />;
  }
  if (
    route.workspaceQuery.error ||
    route.cycleQuery.error ||
    route.collectionQuery.error
  ) {
    const workspaceFailed = Boolean(
      route.workspaceQuery.error || route.cycleQuery.error,
    );
    return (
      <WorkspaceMessage
        title={translateKey(en.equb.collection.collectionUnavailable)}
        description={translateKey(
          en.equb.collection
            .weCouldNotLoadThisCollectionPageCheckYourConnectionAndTryAgain,
        )}
        action={
          <Button
            title={translateKey(en.common.tryAgain)}
            onPress={() =>
              void (workspaceFailed
                ? route.workspaceQuery.refetch()
                : route.collectionQuery.refetch())
            }
            loading={
              workspaceFailed
                ? route.workspaceQuery.isFetching || route.cycleQuery.isFetching
                : route.collectionQuery.isFetching
            }
            mode={buttonMode.OUTLINE}
            tranparent
          />
        }
      />
    );
  }
  if (
    !route.workspaceQuery.data?.workspace ||
    route.workspaceQuery.data.workspace.equbWorkspaceId !== route.workspaceId
  ) {
    return (
      <WorkspaceMessage
        title={translateKey(en.edir.edirworkspacetsx.workspaceUnavailable)}
        description={translateKey(
          en.equb.thisCollectionPageDoesNotMatchAnAvailableEqubWorkspace,
        )}
        action={
          <Button
            title={translateKey(en.equb.payout.back, "equb.payout.back")}
            onPress={() => router.back()}
            mode={buttonMode.OUTLINE}
            tranparent
          />
        }
      />
    );
  }
  if (!route.workspaceQuery.data.actions.readSavings) {
    return (
      <WorkspaceMessage
        title={translateKey(en.equb.collection.collectionAccessUnavailable)}
        description={translateKey(
          en.equb.youDoNotHavePermissionToViewEqubCollectionRecords,
        )}
        action={
          <Button
            title={translateKey(en.equb.payout.back, "equb.payout.back")}
            onPress={() => router.back()}
            mode={buttonMode.OUTLINE}
            tranparent
          />
        }
      />
    );
  }
  return null;
}

export function CollectionRoundRouteScreen() {
  const route = useCollectionRouteData();
  const status = collectionRouteStatus(route);
  if (status) {
    return status;
  }
  if (!route.round) {
    return (
      <WorkspaceMessage
        title={translateKey(en.equb.collection.roundUnavailable)}
        description={translateKey(
          en.equb.collection.thisCollectionRoundCouldNotBeFound,
        )}
        action={
          <Button
            title={translateKey(en.equb.collection.backToCollection)}
            onPress={() => router.back()}
            mode={buttonMode.OUTLINE}
            tranparent
          />
        }
      />
    );
  }
  return (
    <CollectionRoundDetails
      round={route.round}
      currency={route.collectionQuery.data!.currency}
      onBack={() => router.back()}
      onSelectMember={(member: EqubRoundMemberRow) =>
        router.push({
          pathname: "/equb/collection/round/[roundNo]/member/[userId]",
          params: {
            tenantId: route.tenantId!,
            workspaceId: route.workspaceId!,
            cycleId: route.cycleId!,
            roundNo: String(route.roundNo),
            userId: member.userId,
          },
        })
      }
    />
  );
}

export function CollectionMemberRouteScreen() {
  const route = useCollectionRouteData();
  const status = collectionRouteStatus(route);
  if (status) {
    return status;
  }
  const member = route.round?.members.find(
    (item) => item.userId === route.userId,
  );
  if (!route.round || !member) {
    return (
      <WorkspaceMessage
        title={translateKey(en.equb.members.memberUnavailable)}
        description={translateKey(
          en.equb.collection.thisMemberIsNoLongerAssignedToTheSelectedRound,
        )}
        action={
          <Button
            title={translateKey(en.equb.collection.backToRound)}
            onPress={() => router.back()}
            mode={buttonMode.OUTLINE}
            tranparent
          />
        }
      />
    );
  }
  return (
    <CollectionMemberDetails
      tenantId={route.tenantId!}
      workspaceId={route.workspaceId!}
      cycleId={route.cycleId!}
      round={route.round}
      member={member}
      currency={route.collectionQuery.data!.currency}
      paymentMethods={route.collectionQuery.data!.paymentMethods}
      canRecord={
        actionsForCycleContext(
          route.workspaceQuery.data!.actions,
          route.workspaceQuery.data!.isHistorical ||
            isFinishedCycle(route.cycleQuery.data),
        ).manageSavingRecords
      }
      onBack={() => router.back()}
    />
  );
}
