import { z } from "zod";

/** Shared payment channel and optional transaction evidence fields. */
export const PaymentMethodValues = ["CASH", "MOBILE_TRANSFER", "BRANCH_TRANSFER"] as const;
export const PaymentMethodSchema = z.enum(PaymentMethodValues);
export const PaymentRecordingFields = {
  paymentMethod: PaymentMethodSchema,
  externalReference: z.string().trim().max(200).optional().default(""),
  evidenceFileId: z.uuid().optional(),
};

/** A positive installment amount; each endpoint checks it against its live balance. */
export const InstallmentAmountSchema = z.string()
  .regex(/^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/)
  .refine(value => Number(value) > 0, "Enter an amount greater than zero.");
