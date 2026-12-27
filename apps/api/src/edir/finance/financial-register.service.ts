import { BadRequestException, NotFoundException } from "@nestjs/common";
import { EdirValidation } from "@biquedir/validation";
import { Prisma } from "@biquedir/database";
import { edirOperation, ownedWorkspace, audit } from "../workspace/edir-operation.js";
import { paymentCounts } from "../../finance/payment-recording.js";
import { assertEdirFeature } from "../../platform/subscription-plans/entitlements.js";

type Direction = "INCOME" | "EXPENSE";
type RegisterEntry = { entryId: string; direction: string; category: string; description: string; amount: string; occurredAt: string; recordedAt?: string; reference: string | null; source: "MANUAL" | "MEMBER_PAYMENT" | "BENEFIT_SUPPORT"; paymentMethod?: string | null; evidenceFileId?: string | null; evidenceFilename?: string | null; evidenceMediaType?: string | null };

export class EdirFinancialRegisterService {
  async list(headers: Headers, tenant: string, workspace: string, direction: Direction) {
    return edirOperation(headers, tenant, "EDIR_CONTRIBUTION_READ", workspace, async (tx, _actor, tenantId) => {
      await assertEdirFeature(tx, tenantId, workspace, "fullTreasury");
      await ownedWorkspace(tx, tenantId, workspace);
      const manualEntries = await tx.edirFinancialEntry.findMany({
        where: { tenantId, edirWorkspaceId: workspace, direction },
        orderBy: [{ occurredAt: "desc" }, { createdAt: "desc" }],
        include: { evidenceFile: { select: { fileId: true, filename: true, mediaType: true } } },
      });
      const entries: RegisterEntry[] = manualEntries.map((entry) => ({
        entryId: entry.entryId,
        direction: entry.direction,
        category: entry.category,
        description: entry.description,
        amount: entry.amount.toString(),
        occurredAt: entry.occurredAt.toISOString(),
        recordedAt: entry.createdAt.toISOString(),
        reference: entry.reference,
        source: "MANUAL" as const,
        paymentMethod: entry.paymentMethod,
        evidenceFileId: entry.evidenceFileId,
        evidenceFilename: entry.evidenceFile?.filename ?? null,
        evidenceMediaType: entry.evidenceFile?.mediaType ?? null,
      }));

      if (direction === "INCOME") {
        const obligations = await tx.edirContributionObligation.findMany({
          where: { tenantId, edirWorkspaceId: workspace },
          include: {
            edirMembershipRef: { select: { memberNumber: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } },
            obligationIdentityRef: { include: { financepaymentallocationByObligationIdentityId: {
              include: { paymentRef: { select: {
                paymentId: true, paidAt: true, createdAt: true, status: true, externalReference: true, paymentMethod: true,
                financepaymentevidenceByPaymentId: { take: 1, orderBy: { capturedAt: "desc" }, select: { fileId: true, fileRef: { select: { filename: true, mediaType: true } } } },
              } } },
            } } },
          },
        });
        for (const obligation of obligations) {
          const membership = obligation.edirMembershipRef;
          const memberName = [membership.userRef.givenName, membership.userRef.fatherName, membership.userRef.grandfatherName].filter(Boolean).join(" ");
          for (const allocation of obligation.obligationIdentityRef.financepaymentallocationByObligationIdentityId) {
            if (!paymentCounts(allocation.paymentRef.status)) continue;
            const evidence = allocation.paymentRef.financepaymentevidenceByPaymentId[0];
            entries.push({
              entryId: `PAYMENT-${allocation.paymentAllocationId}`,
              direction: "INCOME",
              category: obligation.obligationType === "REGULAR_CONTRIBUTION" ? "CONTRIBUTION" : obligation.obligationType,
              description: `#${membership.memberNumber} ${memberName}  -  ${(obligation.reason || obligation.obligationType.replaceAll("_", " ")).toLowerCase()}`,
              amount: allocation.allocatedAmount.toString(),
              occurredAt: allocation.paymentRef.paidAt.toISOString(),
              recordedAt: allocation.paymentRef.createdAt.toISOString(),
              reference: allocation.paymentRef.externalReference,
              source: "MEMBER_PAYMENT" as const,
              paymentMethod: allocation.paymentRef.paymentMethod,
              evidenceFileId: evidence?.fileId ?? null,
              evidenceFilename: evidence?.fileRef?.filename ?? null,
              evidenceMediaType: evidence?.fileRef?.mediaType ?? null,
            });
          }
        }
        const pendingAdvances = await tx.edirContributionAdvancePayment.findMany({
          where: { tenantId, edirWorkspaceId: workspace, status: "PENDING" },
          include: {
            membership: { select: { memberNumber: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } },
            payment: { select: {
              paymentId: true, paidAt: true, createdAt: true, status: true, externalReference: true, paymentMethod: true,
              financepaymentevidenceByPaymentId: { take: 1, orderBy: { capturedAt: "desc" }, select: { fileId: true, fileRef: { select: { filename: true, mediaType: true } } } },
            } },
          },
        });
        for (const advance of pendingAdvances) {
          if (!paymentCounts(advance.payment.status)) continue;
          const memberName = [advance.membership.userRef.givenName, advance.membership.userRef.fatherName, advance.membership.userRef.grandfatherName].filter(Boolean).join(" ");
          const evidence = advance.payment.financepaymentevidenceByPaymentId[0];
          entries.push({
            entryId: `ADVANCE-${advance.advanceId}`,
            direction: "INCOME",
            category: "CONTRIBUTION",
            description: `#${advance.membership.memberNumber} ${memberName}  -  advance regular contribution`,
            amount: advance.amount.toString(),
            occurredAt: advance.payment.paidAt.toISOString(),
            recordedAt: advance.payment.createdAt.toISOString(),
            reference: advance.payment.externalReference,
            source: "MEMBER_PAYMENT" as const,
            paymentMethod: advance.payment.paymentMethod,
            evidenceFileId: evidence?.fileId ?? null,
            evidenceFilename: evidence?.fileRef?.filename ?? null,
            evidenceMediaType: evidence?.fileRef?.mediaType ?? null,
          });
        }
      } else {
        const support = await tx.edirBenefitFulfillment.findMany({
          where: { tenantId, fulfillmentType: "CASH", status: "COMPLETED", fulfilledAmount: { not: null }, benefitCaseRef: { is: { tenantId, edirWorkspaceId: workspace } } },
          include: { evidenceFileRef: { select: { fileId: true, filename: true, mediaType: true } }, benefitCaseRef: { select: { benefitType: true, edirMembershipRef: { select: { memberNumber: true, userRef: { select: { givenName: true, fatherName: true, grandfatherName: true } } } } } } },
        });
        for (const fulfillment of support) {
          const member = fulfillment.benefitCaseRef.edirMembershipRef;
          const memberName = [member.userRef.givenName, member.userRef.fatherName, member.userRef.grandfatherName].filter(Boolean).join(" ");
          entries.push({
            entryId: `SUPPORT-${fulfillment.benefitFulfillmentId}`,
            direction: "EXPENSE",
            category: "BENEFIT_SUPPORT",
            description: `${fulfillment.paymentMethod.replaceAll("_", " ").toLowerCase()} support  -  #${member.memberNumber} ${memberName}  -  ${fulfillment.benefitCaseRef.benefitType.replaceAll("_", " ").toLowerCase()}`,
            amount: fulfillment.fulfilledAmount!.toString(),
            occurredAt: (fulfillment.fulfilledAt ?? fulfillment.createdAt).toISOString(),
            recordedAt: fulfillment.createdAt.toISOString(),
            reference: fulfillment.reference,
            source: "BENEFIT_SUPPORT" as const,
            paymentMethod: fulfillment.paymentMethod,
            evidenceFileId: fulfillment.evidenceFileRef?.fileId ?? null,
            evidenceFilename: fulfillment.evidenceFileRef?.filename ?? null,
            evidenceMediaType: fulfillment.evidenceFileRef?.mediaType ?? null,
          });
        }
      }

      entries.sort((a, b) => Date.parse(b.recordedAt ?? b.occurredAt) - Date.parse(a.recordedAt ?? a.occurredAt) || Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
      const total = entries.reduce((sum, entry) => sum.plus(entry.amount), new Prisma.Decimal(0));
      return { direction, entries, total: total.toFixed(2), currency: "ETB" };
    });
  }

  create(headers: Headers, tenant: string, workspace: string, input: unknown) {
    return edirOperation(headers, tenant, "EDIR_CONTRIBUTION_RECORD", workspace, async (tx, actor, tenantId, now) => {
      await assertEdirFeature(tx, tenantId, workspace, "fullTreasury");
      const parsed = EdirValidation.FinancialEntryCreate.safeParse(input);
      if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? "Review the income or expense details.");
      if (parsed.data.direction === "INCOME" && !["DONATION", "GRANT", "OTHER_INCOME"].includes(parsed.data.category)) throw new BadRequestException("Choose an income category.");
      if (parsed.data.direction === "EXPENSE" && !["BENEFIT_SUPPORT", "MEETING", "OPERATIONS", "OTHER_EXPENSE"].includes(parsed.data.category)) throw new BadRequestException("Choose an expense category.");
      if (parsed.data.paymentMethod !== "CASH") {
        const file = parsed.data.evidenceFileId ? await tx.recordsFileObject.findFirst({ where: { tenantId, fileId: parsed.data.evidenceFileId, status: "ACTIVE" }, select: { fileId: true } }) : null;
        if (!file) throw new BadRequestException("Upload a valid evidence document for non-cash transactions.");
      }
      const entry = await tx.edirFinancialEntry.create({
        data: {
          tenantId,
          edirWorkspaceId: workspace,
          direction: parsed.data.direction,
          category: parsed.data.category,
          description: parsed.data.description,
          amount: new Prisma.Decimal(parsed.data.amount),
          occurredAt: new Date(parsed.data.occurredAt),
          reference: parsed.data.reference || null,
          paymentMethod: parsed.data.paymentMethod,
          evidenceFileId: parsed.data.evidenceFileId ?? null,
          recordedByUserId: actor,
        },
      });
      await audit(tx, tenantId, actor, "EDIR_FINANCIAL_ENTRY", entry.entryId, `EDIR_${entry.direction}_RECORDED`, {
        category: entry.category,
        description: entry.description,
        amount: entry.amount.toString(),
        currency: "ETB",
        occurredAt: entry.occurredAt.toISOString(),
        reference: entry.reference,
        paymentMethod: entry.paymentMethod,
        evidenceFileId: entry.evidenceFileId,
      });
      return { entryId: entry.entryId, direction: entry.direction };
    });
  }

  // Only MANUAL entries live here; member payments and benefit support are
  // owned by their own modules and can't be changed from the register.
  update(headers: Headers, tenant: string, workspace: string, entryId: string, input: unknown) {
    return edirOperation(headers, tenant, "EDIR_CONTRIBUTION_RECORD", workspace, async (tx, actor, tenantId) => {
      await assertEdirFeature(tx, tenantId, workspace, "fullTreasury");
      const existing = await tx.edirFinancialEntry.findFirst({ where: { tenantId, edirWorkspaceId: workspace, entryId } });
      if (!existing) throw new NotFoundException("This entry no longer exists.");
      const parsed = EdirValidation.FinancialEntryCreate.safeParse(input);
      if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? "Review the income or expense details.");
      if (parsed.data.direction !== existing.direction) throw new BadRequestException("An entry can't be moved between income and expenses.");
      if (parsed.data.direction === "INCOME" && !["DONATION", "GRANT", "OTHER_INCOME"].includes(parsed.data.category)) throw new BadRequestException("Choose an income category.");
      if (parsed.data.direction === "EXPENSE" && !["BENEFIT_SUPPORT", "MEETING", "OPERATIONS", "OTHER_EXPENSE"].includes(parsed.data.category)) throw new BadRequestException("Choose an expense category.");
      if (parsed.data.paymentMethod !== "CASH") {
        const file = parsed.data.evidenceFileId ? await tx.recordsFileObject.findFirst({ where: { tenantId, fileId: parsed.data.evidenceFileId, status: "ACTIVE" }, select: { fileId: true } }) : null;
        if (!file) throw new BadRequestException("Upload a valid evidence document for non-cash transactions.");
      }
      const cash = parsed.data.paymentMethod === "CASH";
      const entry = await tx.edirFinancialEntry.update({
        where: { entryId: existing.entryId },
        data: {
          category: parsed.data.category,
          description: parsed.data.description,
          amount: new Prisma.Decimal(parsed.data.amount),
          occurredAt: new Date(parsed.data.occurredAt),
          reference: cash ? null : parsed.data.reference || null,
          paymentMethod: parsed.data.paymentMethod,
          evidenceFileId: cash ? null : parsed.data.evidenceFileId ?? null,
        },
      });
      await audit(tx, tenantId, actor, "EDIR_FINANCIAL_ENTRY", entry.entryId, `EDIR_${entry.direction}_UPDATED`, {
        before: snapshot(existing),
        after: snapshot(entry),
      });
      return { entryId: entry.entryId, direction: entry.direction };
    });
  }

  remove(headers: Headers, tenant: string, workspace: string, entryId: string) {
    return edirOperation(headers, tenant, "EDIR_CONTRIBUTION_RECORD", workspace, async (tx, actor, tenantId) => {
      await assertEdirFeature(tx, tenantId, workspace, "fullTreasury");
      const existing = await tx.edirFinancialEntry.findFirst({ where: { tenantId, edirWorkspaceId: workspace, entryId } });
      if (!existing) throw new NotFoundException("This entry no longer exists.");
      await tx.edirFinancialEntry.delete({ where: { entryId: existing.entryId } });
      // The table has no soft-delete column; the audit event keeps the record.
      await audit(tx, tenantId, actor, "EDIR_FINANCIAL_ENTRY", existing.entryId, `EDIR_${existing.direction}_DELETED`, snapshot(existing));
      return { entryId: existing.entryId, direction: existing.direction };
    });
  }
}

function snapshot(entry: { category: string; description: string; amount: Prisma.Decimal; occurredAt: Date; reference: string | null; paymentMethod: string; evidenceFileId: string | null }) {
  return {
    category: entry.category,
    description: entry.description,
    amount: entry.amount.toString(),
    currency: "ETB",
    occurredAt: entry.occurredAt.toISOString(),
    reference: entry.reference,
    paymentMethod: entry.paymentMethod,
    evidenceFileId: entry.evidenceFileId,
  };
}
