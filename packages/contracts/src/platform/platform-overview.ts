/** Live figures for the Platform Administration overview page. */
export interface PlatformOverviewStats {
  tenants: { total: number; active: number; edir: number; equb: number };
  workspaces: Record<"EDIR" | "EQUB", { active: number; suspended: number; other: number }>;
  pendingRegistrations: Record<"EDIR" | "EQUB", number>;
  /** Every EDIR falls in exactly one bucket. */
  edirSubscriptions: { current: number; expiringSoon: number; inGrace: number; lapsed: number; noPlan: number };
  /** Confirmed receipts only; current subscription payment records are EQUB per-round installments. */
  collectedMoney: { subscriptionEtb: string; edirEtb: string; equbEtb: string };
  /** Workspaces created in each of the last 12 months, oldest first. */
  monthlyNewWorkspaces: { month: string; edir: number; equb: number }[];
  recentWorkspaces: { name: string; product: "EDIR" | "EQUB"; tenantName: string; status: string; createdAt: string; planName: string | null }[];
  /** EQUB per-round installments submitted and waiting for platform review. */
  pendingRoundPayments: {
    tenantId: string;
    tenantName: string;
    workspaceId: string;
    workspaceName: string;
    cycleId: string;
    cycleName: string;
    subscriptionId: string;
    installmentId: string;
    installmentNo: number;
    amountEtb: string;
    paymentMethod: string | null;
    submittedAt: string;
  }[];
}
