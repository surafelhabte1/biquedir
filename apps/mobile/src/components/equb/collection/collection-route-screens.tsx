import Button, { buttonMode } from "@/src/components/ui/button";
import { apiRequest } from "@/src/services/api";
import { useQuery } from "@tanstack/react-query";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import type { ReactElement } from "react";
import type {
  EqubCycle,
  EqubCollectionRounds,
  EqubRoundMemberRow,
} from "../../../../../../packages/contracts/src/equb/index";
import type { SelectedTenantContext } from "../../../../../../packages/contracts/src/platform/selected-context";
import { useTenantStore } from "@/src/store/tenant.store";
import { useUserStore } from "@/src/store/auth.store";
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

function memberRowBelongsToUser(
  member: EqubRoundMemberRow,
  userId: string | undefined,
) {
  return Boolean(userId && member.userId === userId);
}

function useCollectionRouteData() {
  const params = useLocalSearchParams<RouteParams>();
  const currentUserId = useUserStore((state) => state.userData.id);
  const tenantId = firstParam(params.tenantId);
  const workspaceId = firstParam(params.workspaceId);
  const cycleId = firstParam(params.cycleId);
  const roundNoText = firstParam(params.roundNo);
  const userId = firstParam(params.userId);
  const historicalCycle = useTenantStore((state) => state.historicalCycle);
  const tenantContextQuery = useQuery({
    queryKey: ["tenant-context", currentUserId, tenantId, workspaceId, "EQUB"],
    queryFn: () =>
      apiRequest<SelectedTenantContext>(
        `/api/platform/context/tenant/${encodeURIComponent(tenantId!)}/EQUB?workspaceId=${encodeURIComponent(workspaceId!)}`,
      ),
    enabled: Boolean(currentUserId && tenantId && workspaceId),
    retry: false,
    staleTime: 60_000,
  });
  const memberUserId =
    tenantContextQuery.data?.audience === "MEMBER"
      ? tenantContextQuery.data.userId
      : undefined;
  const isMemberView = memberUserId !== undefined;
  const roundNo = Number(roundNoText);
  const validParams =
    Boolean(tenantId && workspaceId && cycleId) &&
    Number.isSafeInteger(roundNo) &&
    roundNo > 0;
  const workspaceQuery = useQuery({
    queryKey: [
      "equb-workspace",
      currentUserId,
      tenantId,
      workspaceId,
      historicalCycle?.cycleId,
      isMemberView,
    ],
    queryFn: () =>
      loadEqubWorkspace(tenantId!, historicalCycle, workspaceId, isMemberView),
    enabled: Boolean(tenantId && tenantContextQuery.isSuccess),
    retry: false,
  });
  const cycleQuery = useQuery({
    queryKey: ["equb-cycle", tenantId, workspaceId, cycleId, currentUserId],
    queryFn: () =>
      apiRequest<EqubCycle>(
        `${workspacePath(tenantId!, workspaceId!)}/cycles/${encodeURIComponent(cycleId!)}`,
      ),
    enabled: validParams && tenantContextQuery.isSuccess,
    retry: false,
  });
  const collectionQuery = useQuery({
    queryKey: [
      "equb-collection",
      tenantId,
      workspaceId,
      cycleId,
      currentUserId,
    ],
    queryFn: () =>
      apiRequest<EqubCollectionRounds>(
        `${workspacePath(tenantId!, workspaceId!)}/cycles/${encodeURIComponent(cycleId!)}/savings/rounds`,
      ),
    enabled: validParams && tenantContextQuery.isSuccess,
    retry: false,
  });

  return {
    tenantId,
    workspaceId,
    cycleId,
    roundNo,
    userId,
    currentUserId,
    memberUserId,
    isMemberView,
    tenantContextQuery,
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
  if (route.tenantContextQuery.error) {
    return (
      <WorkspaceMessage
        title={translateKey(en.app.couldNotLoadYourDestinations)}
        description={translateKey(en.app.couldNotLoadYourDestinations)}
        action={
          <Button
            title={translateKey(en.common.tryAgain)}
            onPress={() => void route.tenantContextQuery.refetch()}
            loading={route.tenantContextQuery.isFetching}
            mode={buttonMode.OUTLINE}
            tranparent
          />
        }
      />
    );
  }
  if (!route.tenantContextQuery.isSuccess) {
    return <LoadingWorkspace />;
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
  // Members only see their own row, so skip the round list and open it.
  if (route.isMemberView) {
    const ownRow = route.round.members.find((member) =>
      memberRowBelongsToUser(member, route.memberUserId),
    );
    if (ownRow) {
      return (
        <Redirect
          href={{
            pathname: "/equb/collection/round/[roundNo]/member/[userId]",
            params: {
              tenantId: route.tenantId!,
              workspaceId: route.workspaceId!,
              cycleId: route.cycleId!,
              roundNo: String(route.roundNo),
              userId: ownRow.userId,
            },
          }}
        />
      );
    }
  }
  const round = route.isMemberView
    ? {
        ...route.round,
        members: route.round.members.filter((member) =>
          memberRowBelongsToUser(member, route.memberUserId),
        ),
      }
    : route.round;
  return (
    <CollectionRoundDetails
      round={round}
      currency={route.collectionQuery.data!.currency}
      allowFiltering={!route.isMemberView}
      onRefresh={() => route.collectionQuery.refetch()}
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
    (item) =>
      item.userId === route.userId &&
      (!route.isMemberView || memberRowBelongsToUser(item, route.memberUserId)),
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
  const canRecord = actionsForCycleContext(
    route.workspaceQuery.data!.actions,
    route.workspaceQuery.data!.isHistorical ||
      isFinishedCycle(route.cycleQuery.data),
  ).manageSavingRecords;
  return (
    <CollectionMemberDetails
      tenantId={route.tenantId!}
      workspaceId={route.workspaceId!}
      cycleId={route.cycleId!}
      round={route.round}
      rounds={route.collectionQuery.data!.rounds}
      maxRounds={
        route.collectionQuery.data!.maximumPositions ??
        route.collectionQuery.data!.positionCount
      }
      member={member}
      currency={route.collectionQuery.data!.currency}
      paymentMethods={route.collectionQuery.data!.paymentMethods}
      bankAccounts={
        route.workspaceQuery.data.workspace.profile.bankAccounts ?? []
      }
      canRecord={canRecord}
      isMemberSelf={Boolean(
        route.isMemberView &&
        route.memberUserId &&
        route.userId === route.memberUserId,
      )}
      onBack={() => router.back()}
    />
  );
}
