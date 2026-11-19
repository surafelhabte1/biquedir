import type {
  AvailableActions,
  MembershipPage,
  Workspace,
} from "../../../../../packages/contracts/src/edir";

export type EdirData = {
  workspace: Workspace | null;
  actions: AvailableActions | null;
  members: MembershipPage | null;
  serverDate: string | null;
  serverNow: string | null;
  serverNowReceivedAt: number | null;
};
