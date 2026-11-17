import { ConflictException } from "@nestjs/common";
import { Prisma, type TenantTransaction } from "@biquedir/database";

/**
 * Money is recorded the same way for both products: one payment, allocated
 * against one or more obligations. EDIR and EQUB each wrote this out themselves
 * and the two copies drifted, which is how EQUB ended up with no handling for a
 * duplicate reference where EDIR had a clear message for it.
 */

/**
 * A payment in one of these states never counted towards an obligation, so it is
 * left out of every "how much has been paid" sum.
 */
export const SETTLED_PAYMENT_EXCLUSIONS = ["VOID", "REVERSED", "CANCELLED", "FAILED"] as const;

/** The same list for raw SQL, where it appears inside NOT IN (...). */
export const ACTIVE_PAYMENT_SQL = Prisma.sql`status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')`;

/** True when this payment's allocations should be counted. */
export function paymentCounts(status: string) {
  return !SETTLED_PAYMENT_EXCLUSIONS.includes(status as (typeof SETTLED_PAYMENT_EXCLUSIONS)[number]);
}

/** Sums the allocations that actually settled an obligation. */
export function settledTotal(
  allocations: Array<{ allocatedAmount: Prisma.Decimal | string; paymentRef: { status: string } }>,
) {
  return allocations
    .filter((allocation) => paymentCounts(allocation.paymentRef.status))
    .reduce((total, allocation) => total.plus(allocation.allocatedAmount), new Prisma.Decimal(0));
}

/** Computes the total already applied and the remaining amount for installments. */
export function paymentBalance(
  total: Prisma.Decimal | string,
  allocations: Array<{ allocatedAmount: Prisma.Decimal | string; paymentRef: { status: string } }>,
) {
  const paid = settledTotal(allocations);
  const outstanding = Prisma.Decimal.max(new Prisma.Decimal(0), new Prisma.Decimal(total).minus(paid));
  return { paid, outstanding };
}

/** Validates one installment and reports whether it clears the remaining balance. */
export function validateInstallment(amount: Prisma.Decimal, outstanding: Prisma.Decimal, messages?: { paid?: string; exceeds?: string }) {
  if (outstanding.lessThanOrEqualTo(0)) throw new ConflictException(messages?.paid ?? "This obligation is already fully paid.");
  if (amount.greaterThan(outstanding)) throw new ConflictException(messages?.exceeds ?? "Payment cannot exceed the outstanding balance.");
  return outstanding.equals(amount);
}

export interface RecordedPayment {
  payerUserId?: string | null;
  amount: Prisma.Decimal | string;
  currency?: string;
  paymentMethod: string;
  paidAt: Date | string;
  externalReference?: string | null;
  recordedByUserId: string;
}

/**
 * Writes the payment itself. A repeated external reference is reported as a
 * conflict the officer can act on rather than surfacing as a database error.
 */
export async function recordPayment(
  tx: TenantTransaction,
  tenantId: string,
  input: RecordedPayment,
): Promise<string> {
  const payment = await tx.financePayment
    .create({
      data: {
        tenantId,
        payerUserId: input.payerUserId ?? null,
        amount: input.amount,
        currency: input.currency ?? "ETB",
        paymentMethod: input.paymentMethod,
        paidAt: input.paidAt,
        externalReference: input.externalReference ?? null,
        status: "RECORDED",
        recordedByUserId: input.recordedByUserId,
      },
      select: { paymentId: true },
    })
    .catch((error: unknown) => {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
        throw new ConflictException(
          "This payment reference is already recorded. Review the reference before saving.",
        );
      throw error;
    });
  return payment.paymentId;
}

/** Splits a payment across the obligations it settles. */
export async function allocatePayment(
  tx: TenantTransaction,
  tenantId: string,
  paymentId: string,
  allocations: Array<{ obligationIdentityId: string; allocatedAmount: Prisma.Decimal | string }>,
) {
  if (!allocations.length) return;
  await tx.financePaymentAllocation.createMany({
    data: allocations.map((allocation) => ({
      tenantId,
      paymentId,
      obligationIdentityId: allocation.obligationIdentityId,
      allocatedAmount: allocation.allocatedAmount,
    })),
  });
}

/** Moves evidence a member attached onto the recorded payment. */
export async function attachPaymentEvidence(
  tx: TenantTransaction,
  tenantId: string,
  paymentId: string,
  fileId: string,
  capturedByUserId: string,
) {
  const file = await tx.recordsFileObject.findFirst({
    where: { tenantId, fileId, status: "ACTIVE" },
    select: { fileId: true, mediaType: true },
  });
  if (!file) return;
  await tx.financePaymentEvidence.create({
    data: {
      tenantId,
      paymentId,
      fileId: file.fileId,
      evidenceType: file.mediaType === "application/pdf" ? "DOCUMENT" : "IMAGE",
      capturedByUserId,
    },
  });
}
