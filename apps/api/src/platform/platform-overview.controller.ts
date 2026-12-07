import { Controller, Get, Header, Req } from "@nestjs/common";
import { prisma, withTenantTransaction } from "@biquedir/database";
import type { IncomingHttpHeaders } from "node:http";
import type { PlatformOverviewStats } from "@biquedir/contracts/platform";
import { requirePlatformAdmin } from "./platform-admin.js";
import { SUBSCRIPTION_GRACE_DAYS, isSubscriptionLapseSuspension } from "./subscription-plans/entitlements.js";
import { subscriptionPeriodEnd } from "./subscription-plans/subscription-period.js";

type Request = { headers: IncomingHttpHeaders };
type StatusCounts = { active: number; suspended: number; other: number };

const DAY_MS = 86_400_000;
/** Matches the admin overview's "plan expires in N days" reminder window. */
const EXPIRING_SOON_DAYS = 10;
const ETHIOPIAN_MONTH_FORMATTER = new Intl.DateTimeFormat("en-u-ca-ethiopic", {
  timeZone: "Africa/Addis_Ababa",
  year: "numeric",
  month: "numeric",
});

function monthKey(date: Date) {
  const parts = ETHIOPIAN_MONTH_FORMATTER.formatToParts(date);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  return `EC-${year}-${String(month).padStart(2, "0")}`;
}

function countStatus(counts: StatusCounts, status: string) {
  if (status === "ACTIVE") counts.active += 1;
  else if (status === "SUSPENDED") counts.suspended += 1;
  else counts.other += 1;
}

function amountToCents(value: string) {
  const [whole = "0", fraction = ""] = value.split(".");
  const normalized = fraction.padEnd(3, "0");
  const cents = BigInt(whole || "0") * 100n + BigInt(normalized.slice(0, 2) || "0");
  return cents + (Number(normalized[2] ?? "0") >= 5 ? 1n : 0n);
}

function centsToAmount(cents: bigint) {
  return `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
}

/** Live figures for the Platform Administration overview. */
@Controller("api/platform/overview")
export class PlatformOverviewController {
  @Get()
  @Header("Cache-Control", "no-store")
  async stats(@Req() request: Request): Promise<PlatformOverviewStats> {
    await requirePlatformAdmin(request.headers);
    const now = new Date();
    const currentEthiopianMonth = monthKey(now);
    const [ethiopianYear, currentMonth] = currentEthiopianMonth.replace(/^EC-/, "").split("-").map(Number);
    const months = Array.from({ length: currentMonth! }, (_, index) => `EC-${ethiopianYear}-${String(index + 1).padStart(2, "0")}`);
    const growth = new Map(months.map((month) => [month, { month, edir: 0, equb: 0 }]));

    const tenantRows = await prisma.platformTenant.findMany({
      where: { lifecycleStatus: { not: "DECOMMISSIONED" } },
      select: { tenantId: true, name: true, tenantType: true, lifecycleStatus: true },
    });
    const tenants = { total: tenantRows.length, active: 0, edir: 0, equb: 0 };
    const workspaces = { EDIR: { active: 0, suspended: 0, other: 0 }, EQUB: { active: 0, suspended: 0, other: 0 } };
    const edirSubscriptions = { current: 0, expiringSoon: 0, inGrace: 0, lapsed: 0, noPlan: 0 };
    const collectedMoney = { subscriptionEtb: 0n, edirEtb: 0n, equbEtb: 0n };
    const recent: PlatformOverviewStats["recentWorkspaces"] = [];
    const pendingRoundPayments: PlatformOverviewStats["pendingRoundPayments"] = [];

    for (const tenant of tenantRows) {
      if (tenant.lifecycleStatus === "ACTIVE") tenants.active += 1;
      if (tenant.tenantType === "EDIR") tenants.edir += 1;
      if (tenant.tenantType === "EQUB") tenants.equb += 1;
      if (tenant.tenantType !== "EDIR" && tenant.tenantType !== "EQUB") continue;
      const product = tenant.tenantType;
      await withTenantTransaction(tenant.tenantId, async (tx) => {
        if (product === "EDIR") {
          const [row] = await tx.$queryRaw<{ amount: string }[]>`
            SELECT COALESCE(sum(receipts.amount), 0)::text AS amount
            FROM (
              SELECT DISTINCT payment.payment_id, payment.amount
              FROM finance.payment payment
              JOIN finance.payment_allocation allocation
                ON allocation.tenant_id = payment.tenant_id
                AND allocation.payment_id = payment.payment_id
              JOIN finance.obligation_identity oi
                ON oi.tenant_id = allocation.tenant_id
                AND oi.obligation_identity_id = allocation.obligation_identity_id
              WHERE payment.tenant_id = ${tenant.tenantId}::uuid
                AND oi.domain = 'EDIR'
                AND payment.status NOT IN ('VOID', 'REVERSED', 'CANCELLED', 'FAILED')
            ) receipts`;
          collectedMoney.edirEtb += amountToCents(row?.amount ?? "0");
        } else {
          const [row] = await tx.$queryRaw<{ amount: string; subscriptions: string }[]>`
            SELECT
              COALESCE((
                SELECT sum(payment.amount)
                FROM finance.payment payment
                WHERE payment.tenant_id = ${tenant.tenantId}::uuid
                  AND payment.status NOT IN ('VOID', 'REVERSED', 'CANCELLED', 'FAILED')
                  AND (
                    EXISTS (
                      SELECT 1
                      FROM finance.payment_allocation allocation
                      JOIN finance.obligation_identity oi
                        ON oi.tenant_id = allocation.tenant_id
                        AND oi.obligation_identity_id = allocation.obligation_identity_id
                      WHERE allocation.tenant_id = payment.tenant_id
                        AND allocation.payment_id = payment.payment_id
                        AND oi.domain = 'EQUB'
                    )
                    OR EXISTS (
                      SELECT 1 FROM equb.advance_round_payment advance
                      WHERE advance.tenant_id = payment.tenant_id
                        AND advance.payment_id = payment.payment_id
                    )
                  )
              ), 0)::text AS amount,
              COALESCE((
                SELECT sum(installment.amount_etb)
                FROM platform.subscription_installment installment
                JOIN platform.subscription_assignment assignment
                  ON assignment.tenant_id = installment.tenant_id
                  AND assignment.subscription_id = installment.subscription_id
                WHERE installment.tenant_id = ${tenant.tenantId}::uuid
                  AND assignment.product_code = 'EQUB'
                  AND installment.status = 'PAID'
              ), 0)::text AS subscriptions`;
          collectedMoney.equbEtb += amountToCents(row?.amount ?? "0");
          collectedMoney.subscriptionEtb += amountToCents(row?.subscriptions ?? "0");
        }
        const subscriptions = await tx.platformSubscription.findMany({
          where: { tenantId: tenant.tenantId, productCode: product, status: "ACTIVE" },
          select: { edirWorkspaceId: true, startedAt: true, billingInterval: true, planRef: { select: { name: true } } },
          orderBy: { startedAt: "desc" },
        });
        if (product === "EDIR") {
          const rows = await tx.edirWorkspace.findMany({
            where: { tenantId: tenant.tenantId, status: { not: "DECOMMISSIONED" } },
            select: { edirWorkspaceId: true, name: true, status: true, createdAt: true, profileJson: true },
          });
          // Latest active subscription per workspace.
          const latest = new Map<string, (typeof subscriptions)[number]>();
          for (const subscription of subscriptions) if (subscription.edirWorkspaceId && !latest.has(subscription.edirWorkspaceId)) latest.set(subscription.edirWorkspaceId, subscription);
          for (const row of rows) {
            countStatus(workspaces.EDIR, row.status);
            const bucket = growth.get(monthKey(row.createdAt));
            if (bucket) bucket.edir += 1;
            const subscription = latest.get(row.edirWorkspaceId);
            const end = subscription ? subscriptionPeriodEnd(subscription.startedAt, subscription.billingInterval) : null;
            if (isSubscriptionLapseSuspension(row)) edirSubscriptions.lapsed += 1;
            else if (!subscription) edirSubscriptions.noPlan += 1;
            else if (!end || end.getTime() - now.getTime() > EXPIRING_SOON_DAYS * DAY_MS) edirSubscriptions.current += 1;
            else if (end.getTime() > now.getTime()) edirSubscriptions.expiringSoon += 1;
            else if (end.getTime() + SUBSCRIPTION_GRACE_DAYS * DAY_MS > now.getTime()) edirSubscriptions.inGrace += 1;
            else edirSubscriptions.lapsed += 1;
            recent.push({ name: row.name, product, tenantName: tenant.name, status: row.status, createdAt: row.createdAt.toISOString(), planName: subscription?.planRef.name ?? null });
          }
        } else {
          const rows = await tx.equbWorkspace.findMany({
            where: { tenantId: tenant.tenantId, status: { not: "DECOMMISSIONED" } },
            select: { equbWorkspaceId: true, name: true, status: true, createdAt: true },
          });
          for (const row of rows) {
            countStatus(workspaces.EQUB, row.status);
            const bucket = growth.get(monthKey(row.createdAt));
            if (bucket) bucket.equb += 1;
            recent.push({ name: row.name, product, tenantName: tenant.name, status: row.status, createdAt: row.createdAt.toISOString(), planName: null });
          }
          const submittedInstallments = await tx.platformSubscriptionInstallment.findMany({
            where: {
              tenantId: tenant.tenantId,
              status: "SUBMITTED",
              subscriptionRef: { is: { productCode: "EQUB", status: "ACTIVE", billingMode: "PER_ROUND" } },
            },
            orderBy: { submittedAt: "desc" },
            take: 30,
            select: {
              installmentId: true,
              subscriptionId: true,
              installmentNo: true,
              amountEtb: true,
              paymentMethod: true,
              submittedAt: true,
              createdAt: true,
              subscriptionRef: {
                select: {
                  equbCycleId: true,
                  equbCycleRef: {
                    select: {
                      name: true,
                      equbWorkspaceId: true,
                      equbWorkspaceRef: { select: { name: true } },
                    },
                  },
                },
              },
            },
          });
          for (const installment of submittedInstallments) {
            const cycle = installment.subscriptionRef.equbCycleRef;
            if (!cycle) continue;
            pendingRoundPayments.push({
              tenantId: tenant.tenantId,
              tenantName: tenant.name,
              workspaceId: cycle.equbWorkspaceId,
              workspaceName: cycle.equbWorkspaceRef.name,
              cycleId: installment.subscriptionRef.equbCycleId!,
              cycleName: cycle.name,
              subscriptionId: installment.subscriptionId,
              installmentId: installment.installmentId,
              installmentNo: installment.installmentNo,
              amountEtb: installment.amountEtb.toFixed(2),
              paymentMethod: installment.paymentMethod,
              submittedAt: (installment.submittedAt ?? installment.createdAt).toISOString(),
            });
          }
        }
      });
    }

    const pending = await prisma.platformRegistrationRequest.groupBy({
      by: ["productCode"],
      where: { status: "PENDING" },
      _count: { _all: true },
    });

    return {
      tenants,
      workspaces,
      pendingRegistrations: {
        EDIR: pending.find((row) => row.productCode === "EDIR")?._count._all ?? 0,
        EQUB: pending.find((row) => row.productCode === "EQUB")?._count._all ?? 0,
      },
      edirSubscriptions,
      collectedMoney: {
        subscriptionEtb: centsToAmount(collectedMoney.subscriptionEtb),
        edirEtb: centsToAmount(collectedMoney.edirEtb),
        equbEtb: centsToAmount(collectedMoney.equbEtb),
      },
      monthlyNewWorkspaces: [...growth.values()],
      recentWorkspaces: recent.sort((left, right) => right.createdAt.localeCompare(left.createdAt)).slice(0, 6),
      pendingRoundPayments: pendingRoundPayments.sort((left, right) => right.submittedAt.localeCompare(left.submittedAt)).slice(0, 20),
    };
  }
}
