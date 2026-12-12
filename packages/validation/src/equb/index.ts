import { z } from "zod";
import { WorkspaceAdministratorSchema } from "../shared/workspace.ts";
import { IdentifierTypeSchema } from "../platform/person.ts";
const text = (max: number) => z.string().trim().min(1).max(max).refine(value => !/[\u0000-\u001f\u007f]/.test(value));
const workspaceName = z.string().trim().min(2).max(200).refine(value => !/[\u0000-\u001f\u007f]/.test(value));
const count = z.number().int().min(1).max(100000);
const amount = z.string().regex(/^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/).refine(value => Number(value) > 0);
const bankAccountSchema = z.strictObject({
  id: z.uuid(),
  bankName: text(120),
  accountNumber: text(64),
  isActive: z.boolean(),
});
const bankAccountInputSchema = z.strictObject({
  id: z.uuid().optional(),
  bankName: text(120),
  accountNumber: text(64),
  isActive: z.boolean(),
});
export const BankAccountsSchema = z.array(bankAccountSchema).max(50)
  .refine((accounts) => new Set(accounts.map((account) => account.id)).size === accounts.length, "Bank account IDs must be unique.");
const bankAccountUpdates = z.array(bankAccountInputSchema).max(50)
  .refine((accounts) => {
    const ids = accounts.flatMap((account) => account.id ? [account.id] : []);
    return new Set(ids).size === ids.length;
  }, "Bank account IDs must be unique.");
/** Interval, in days, for each named saving frequency. CUSTOM supplies its own interval. */
export const FrequencyIntervalDays: Record<string, number> = {
  DAILY: 1, WEEKLY: 7, BIWEEKLY: 14, TRIWEEKLY: 21, MONTHLY: 30, BIMONTHLY: 60, QUARTERLY: 90,
};
export const ProfileSchema = z.strictObject({
  contributionAmount: amount.optional(),
  frequencyCode: text(80).optional(),
  frequencyIntervalDays: count.optional(),
  hospitalityContribution: amount.optional(),
  memberCapacity: count.optional(),
  memberCarryForwardOpenRoundNo: count.optional(),
  /** Legacy saved value; converted to an exact round number by the API/UI. */
  memberCarryForwardLeadRounds: z.number().int().min(1).max(100000).optional(),
  officerRoles: z.array(z.enum(["CHAIRPERSON", "SECRETARY", "COLLECTOR"])).min(1).refine((v) => new Set(v).size === v.length).optional(),
  venue: text(300).optional(),
  sessionSchedule: text(500).optional(),
  description: text(1000).optional(),
  administrator: WorkspaceAdministratorSchema.optional(),
  meetingDay: z.enum(["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"]).optional(),
  meetingTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  paymentDeadlineHours: z.number().int().min(0).max(720).optional(),
  guarantorRequired: z.boolean().optional(),
  consecutiveMissLimit: z.number().int().min(1).max(24).optional(),
  bankAccountInfo: text(500).optional(),
  bankAccounts: BankAccountsSchema.optional(),
  drawMode: z.enum(["PER_ROUND", "UPFRONT"]).optional(),
  financialAmountSettings: z.record(z.string(), z.any()).optional(),
});
const positiveMoney = z.string().regex(/^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/).refine(v => Number(v) > 0 || v === "", { message: "Enter a valid amount." });
const optionalMoney = z.string().regex(/^(?:|(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?)$/).default("");
const customAmountItem = z.strictObject({ id: z.uuid(), name: z.string().trim().min(2).max(100), amount: optionalMoney });
const equbAmountMap = <T extends string>(keys: readonly T[]) =>
  z.strictObject(Object.fromEntries(keys.map(k => [k, optionalMoney])) as Record<T, typeof optionalMoney>);
export const EqubPenaltyReasons = ["LATE_PAYMENT", "MISSED_ROUND", "PARTIAL_PAYMENT", "ABSENCE", "OTHER"] as const;
export const EqubFeeTypes = ["REGISTRATION", "ROUND_SALE", "OTHER"] as const;
export const EqubFinancialAmountSettings = z.strictObject({
  penaltyAmounts: equbAmountMap(EqubPenaltyReasons),
  feeAmounts: equbAmountMap(EqubFeeTypes),
  customPenaltyAmounts: z.array(customAmountItem).max(100).refine(items => new Set(items.map(i => i.id)).size === items.length, "Custom penalty type IDs must be unique."),
  customFeeAmounts: z.array(customAmountItem).max(100).refine(items => new Set(items.map(i => i.id)).size === items.length, "Custom fee type IDs must be unique."),
});
export const EqubSettingsSectionUpdate = z.discriminatedUnion("section", [
  z.strictObject({
    section: z.literal("penalties"),
    penaltyAmounts: equbAmountMap(EqubPenaltyReasons),
    customPenaltyAmounts: z.array(customAmountItem).max(100),
  }),
  z.strictObject({
    section: z.literal("fees"),
    feeAmounts: equbAmountMap(EqubFeeTypes),
    customFeeAmounts: z.array(customAmountItem).max(100),
  }),
]);
export const UpdateWorkspaceProfileSchema = z.strictObject({
  contributionAmount: amount.optional().nullable(),
  frequencyCode: text(80).optional().nullable(),
  frequencyIntervalDays: count.optional().nullable(),
  hospitalityContribution: amount.optional().nullable(),
  memberCapacity: count.optional().nullable(),
  memberCarryForwardOpenRoundNo: count.optional().nullable(),
  /** Accepted temporarily for clients that still submit the older field. */
  memberCarryForwardLeadRounds: z.number().int().min(1).max(100000).optional().nullable(),
  officerRoles: z.array(z.enum(["CHAIRPERSON", "SECRETARY", "COLLECTOR"])).min(1).refine((v) => new Set(v).size === v.length).optional().nullable(),
  meetingDay: z.enum(["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"]).optional().nullable(),
  meetingTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional().nullable(),
  venue: text(300).optional().nullable(),
  paymentDeadlineHours: z.number().int().min(0).max(720).optional().nullable(),
  guarantorRequired: z.boolean().optional().nullable(),
  consecutiveMissLimit: z.number().int().min(1).max(24).optional().nullable(),
  bankAccounts: bankAccountUpdates.optional(),
  drawMode: z.enum(["PER_ROUND", "UPFRONT"]).optional().nullable(),
});
export const RulesSchema = z.strictObject({
  contributionAmount: amount, currency: z.string().regex(/^[A-Z]{3}$/).default("ETB"),
  frequencyCode: text(80), frequencyIntervalDays: count.optional(),
  expectedTurnCount: count.optional(), durationPeriods: count.optional(), memberCapacity: count.optional(),
  allowMultiplePositions: z.boolean().default(true),
  /** Exact round number at which next-cycle member selection opens. */
  memberCarryForwardOpenRoundNo: count.optional(),
  /** Legacy snapshots store this as an ordinal from the end; normalized by the API. */
  memberCarryForwardLeadRounds: count.optional(),
  // Which officer roles this EQUB has. Mandatory: at least one must be selected. Unselected roles
  // are hidden from officer assignment and payout signatures. Defaults to all three so existing
  // cycle snapshots (saved before this field existed) still parse.
  officerRoles: z.array(z.enum(["CHAIRPERSON", "SECRETARY", "COLLECTOR"]))
    .min(1, "Select at least one officer role.")
    .refine((values) => new Set(values).size === values.length, "Officer roles must be unique.")
    .default(["CHAIRPERSON", "SECRETARY", "COLLECTOR"]),
  sessionSchedule: text(500).optional(),
  meetingDay: z.enum(["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"]).optional(),
  meetingTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  venue: text(300).optional(), selectionMethod: text(80).optional(),
  drawMode: z.enum(["PER_ROUND", "UPFRONT"]).default("PER_ROUND"),
  paymentMethods: z.array(text(80)).min(1).max(10).refine(values => new Set(values).size === values.length).optional(),
  eligibilityRules: text(1000).optional(), missedContributionRules: text(1000).optional(), penalties: text(1000).optional(),
  drawOrderRules: text(1000).optional(), payoutConditions: text(1000).optional(), hospitalityContribution: amount.optional(),
  cycleCompletionRules: text(1000).optional(),
  /** What a member pays the equb to take a round without a draw; booked as cycle income. */
  roundSalePrice: amount.optional(),
  /** Per-cycle penalty rules. A cycle's own values always win over any default (AC-405-08). */
  penaltyType: z.enum(["NONE", "FIXED", "PERCENT"]).default("NONE"),
  penaltyValue: amount.optional(),
  penaltyGraceDays: z.number().int().min(0).max(365).optional(),
}).superRefine((value, context) => {
  if (value.penaltyType !== "NONE" && value.penaltyValue === undefined) {
    context.addIssue({ code: "custom", path: ["penaltyValue"], message: "Set the penalty amount or percentage." });
  }
  if (value.penaltyType === "NONE" && value.penaltyValue !== undefined) {
    context.addIssue({ code: "custom", path: ["penaltyValue"], message: "Choose a penalty type before setting a value." });
  }
  if (value.penaltyType === "PERCENT" && value.penaltyValue !== undefined && Number(value.penaltyValue) > 100) {
    context.addIssue({ code: "custom", path: ["penaltyValue"], message: "A percentage penalty cannot exceed 100." });
  }
  // Round count is derived from participant positions at runtime, so neither expectedTurnCount nor durationPeriods is required.
  if (value.frequencyCode === "CUSTOM" && value.frequencyIntervalDays === undefined) {
    context.addIssue({ code: "custom", path: ["frequencyIntervalDays"], message: "A custom frequency requires an interval in days." });
  }
  if (value.frequencyCode !== "CUSTOM" && value.frequencyIntervalDays !== undefined) {
    context.addIssue({ code: "custom", path: ["frequencyIntervalDays"], message: "An interval is only used with a custom frequency." });
  }
});
export const CreateWorkspaceSchema = z.strictObject({
  name: workspaceName,
  profile: ProfileSchema.extend({ administrator: WorkspaceAdministratorSchema }),
});
export const CreateTemplateSchema = z.strictObject({ name: text(200), rules: RulesSchema });
export const CreateCycleSchema = z.strictObject({
  name: text(200), templateId: z.uuid().optional(), rules: RulesSchema.optional(), startsOn: z.iso.date().optional(), endsOn: z.iso.date().optional(),
}).refine(value => (value.templateId !== undefined) !== (value.rules !== undefined), { message: "Supply rules or a template, exclusively." })
  .refine(value => !value.endsOn || !value.startsOn || value.endsOn >= value.startsOn, { message: "Invalid date range." });
export const ConfigureCycleSchema = z.strictObject({ rules: RulesSchema, startsOn: z.iso.date().optional() });
export const ReadyCycleSchema = z.strictObject({});
/**
 * One full saving earns one position, so a share is a portion of a single position
 * and every share on a position must add up to exactly one full saving.
 * The tolerance only absorbs decimal rounding (a third is stored as 0.3333);
 * the position still owes the full saving amount regardless of how it is split.
 */
const share = z.number().gt(0).max(1);
export const PositionShareTolerance = 0.01;
export function positionSharesComplete(total: number) {
  return Math.abs(total - 1) <= PositionShareTolerance;
}
/** A share holder on a shared position is written down, not managed, so a name is all
    that identifies them. */
const coMemberName = z.string().trim().min(2).max(200);
const ShareHolderInputSchema = z.strictObject({ name: coMemberName, contributionFraction: share });
export const EnrollParticipationSchema = z.strictObject({
  userId: z.uuid(),
  participationNo: count.optional(),
  /** The positions the member picked; any shortfall is assigned automatically. */
  participationNos: z.array(count).max(20).optional(),
  /** A member saving N full savings is enrolled into N positions. */
  positionCount: z.number().int().min(1).max(20).default(1),
  contributionFraction: share.default(1),
  shareHolders: z.array(ShareHolderInputSchema).max(19).optional(),
}).superRefine((value, context) => {
  const coTotal = (value.shareHolders ?? []).reduce((total, co) => total + co.contributionFraction, 0);
  if (value.positionCount > 1 && (value.contributionFraction !== 1 || coTotal > 0)) {
    context.addIssue({
      code: "custom", path: ["positionCount"],
      message: "A member taking several positions holds each one in full, so those positions cannot be shared.",
    });
    return;
  }
  if (value.positionCount > 1 && value.participationNo !== undefined) {
    context.addIssue({
      code: "custom", path: ["participationNo"],
      message: "Use participationNos to pick the positions when enrolling more than one.",
    });
  }
  const picked = value.participationNos ?? [];
  if (picked.length > value.positionCount) {
    context.addIssue({
      code: "custom", path: ["participationNos"],
      message: "More positions were picked than the saving pays for.",
    });
  }
  if (new Set(picked).size !== picked.length) {
    context.addIssue({
      code: "custom", path: ["participationNos"],
      message: "The same position cannot be picked twice.",
    });
  }
  if (!positionSharesComplete(value.contributionFraction + coTotal)) {
    context.addIssue({
      code: "custom", path: ["shareHolders"],
      message: "The shares on a position must add up to exactly one full saving.",
    });
  }
});
export const AssignParticipationPositionSchema = z.strictObject({ participationNo: count });
/** Sets how many full savings a member makes, and so how many positions they hold. */
export const SetPositionCountSchema = z.strictObject({
  positionCount: z.number().int().min(1).max(20),
  participationNos: z.array(count).max(20).optional(),
}).superRefine((value, context) => {
  const picked = value.participationNos ?? [];
  if (picked.length > value.positionCount) {
    context.addIssue({
      code: "custom", path: ["participationNos"],
      message: "More positions were picked than the saving pays for.",
    });
  }
  if (new Set(picked).size !== picked.length) {
    context.addIssue({
      code: "custom", path: ["participationNos"],
      message: "The same position cannot be picked twice.",
    });
  }
});
/**
 * The whole split of one position in a single step: the holder's share plus every
 * share holder. Shares are decimals of one full saving and must add up to one, so the
 * set is validated together rather than one row at a time.
 */
export const SetPositionSharesSchema = z.strictObject({
  contributionFraction: share,
  shareHolders: z.array(ShareHolderInputSchema).max(19).default([]),
}).superRefine((value, context) => {
  const seen = new Set<string>();
  for (const co of value.shareHolders) {
    const key = co.name.trim().toLowerCase();
    if (seen.has(key)) {
      context.addIssue({
        code: "custom", path: ["shareHolders"],
        message: "The same share holder cannot take two shares of one position.",
      });
      return;
    }
    seen.add(key);
  }
  const total = value.contributionFraction
    + value.shareHolders.reduce((sum, co) => sum + co.contributionFraction, 0);
  if (!positionSharesComplete(total)) {
    context.addIssue({
      code: "custom", path: ["shareHolders"],
      message: `The shares add up to ${total.toFixed(2)}; they must add up to 1.00.`,
    });
  }
});

export const AddShareHolderSchema = z.strictObject({ name: coMemberName, contributionFraction: share });
export const UpdateShareHolderFractionSchema = z.strictObject({ contributionFraction: share });
export const ActivateCycleSchema = z.strictObject({});
export const PageSchema = z.strictObject({ limit: z.coerce.number().int().min(1).max(50).default(20), cursor: z.uuid().optional() });
export const ParticipantDirectorySchema = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().max(120).default(""),
  status: z.enum(["ALL", "ACTIVE", "INACTIVE"]).default("ALL"),
  payoutStatus: z.enum(["ALL", "NOT_SCHEDULED", "ORDER_ASSIGNED", "AUTHORIZED", "PARTIALLY_PAID", "PAID"]).default("ALL"),
});

export const UpdateParticipantProfileSchema = z.strictObject({
  name: text(200),
  /** A member has to be reachable, so the main number is not optional. */
  phone: z.string().trim().min(5).max(40),
  alternatePhone: z.string().trim().max(40).or(z.literal("")).nullable().optional(),
  email: z.string().trim().max(254)
    .refine((value) => !value || z.email().safeParse(value).success, "Enter a valid email address.")
    .nullable().optional(),
  identityType: IdentifierTypeSchema.or(z.literal("")).nullable().optional(),
  identityValue: z.string().trim().max(200).or(z.literal("")).nullable().optional(),
  role: z.string().trim().max(50).nullable().optional(),
  roles: z.array(z.enum(["CHAIRPERSON", "SECRETARY", "COLLECTOR"])).max(3)
    .refine((roles) => new Set(roles).size === roles.length, "Officer roles must be unique.")
    .optional(),
}).superRefine((value, context) => {
  if (value.role !== undefined && value.roles !== undefined) {
    context.addIssue({
      code: "custom",
      path: ["roles"],
      message: "Send either the legacy role or the officer roles array, not both.",
    });

  }
  // An identifier is one fact in two boxes, so neither stands alone.
  const type = value.identityType ? String(value.identityType) : "";
  const id = value.identityValue ? String(value.identityValue) : "";
  if (Boolean(type) !== Boolean(id)) {
    context.addIssue({
      code: "custom",
      path: [type ? "identityValue" : "identityType"],
      message: "Give both the identifier type and its value, or neither.",
    });
  }
});

export const TransferOwnershipSchema = z.strictObject({
  participationId: z.uuid(),
  password: z.string().min(1).max(256),
});

export const UpdateContributionSettingsSchema = z.strictObject({
  contributionAmount: amount,
  frequencyCode: text(80),
  frequencyIntervalDays: count.optional(),
});

export const RecordExpenseSchema = z.strictObject({
  roundNo: z.coerce.number().int().min(1).max(1000).optional(),
  expenseName: text(200),
  category: text(100),
  description: text(1000),
  amount: z.coerce.string().regex(/^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/).refine(value => Number(value) > 0),
  currency: z.string().regex(/^[A-Z]{3}$/).default("ETB"),
  date: z.string().trim().min(4).max(40),
  evidence: z.string().trim().max(1000).optional().nullable(),
  submitForApproval: z.boolean().optional(),
});

export const ReviewExpenseSchema = z.strictObject({
  approved: z.boolean(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export const RecordIncomeSchema = z.strictObject({
  incomeName: text(200),
  category: text(100),
  description: z.string().trim().max(1000).optional(),
  amount: z.coerce.string().regex(/^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/).refine(value => Number(value) > 0),
  currency: z.string().regex(/^[A-Z]{3}$/).default("ETB"),
  date: z.string().trim().min(4).max(40),
  roundNo: z.coerce.number().int().min(1).max(1000).optional(),
});

/* ---------------------------------------------------------------- Savings */
/** Cash is handed over in person; the two transfers cover every remote channel. */
export const SavingPaymentMethods = ["CASH", "MOBILE_TRANSFER", "BRANCH_TRANSFER"] as const;
const savingMethod = z.enum(SavingPaymentMethods);
/** A transfer always carries a transaction id, and cash never does. */
export function paymentMethodNeedsReference(method: string) {
  return method !== "CASH";
}
const savingAllocation = z.strictObject({ obligationId: z.uuid(), amount: amount });
const savingAllocations = z.array(savingAllocation).min(1).max(60)
  .refine(values => new Set(values.map(v => v.obligationId)).size === values.length, {
    message: "Each round can only be allocated once per payment.",
  });
const futureRoundPayment = z.strictObject({
  roundNo: z.number().int().positive(),
  cycleParticipationIds: z.array(z.uuid()).min(1).max(100_000),
}).refine(value => new Set(value.cycleParticipationIds).size === value.cycleParticipationIds.length, {
  message: "A position can only be included once per future round.",
});
const futureRoundPayments = z.array(futureRoundPayment).max(100_000)
  .refine(values => new Set(values.map(value => value.roundNo)).size === values.length, {
    message: "Each future round can only be added once.",
  });

/** Admin records money already collected; allocations spread it across rounds. */
export const RecordSavingPaymentSchema = z.strictObject({
  cycleParticipationId: z.uuid(),
  payerUserId: z.uuid().optional(),
  paymentMethod: savingMethod,
  paidAt: z.iso.date(),
  bankAccountId: z.uuid().optional(),
  externalReference: z.string().trim().max(200).optional(),
  evidenceFileId: z.uuid().optional(),
  note: z.string().trim().max(1000).optional(),
  allocations: savingAllocations.optional(),
  futureRoundPayments: futureRoundPayments.optional(),
}).superRefine((value, context) => {
  if (!value.allocations?.length && !value.futureRoundPayments?.length) {
    context.addIssue({ code: "custom", path: ["allocations"], message: "Add a current or future round payment." });
  }
  if (value.paymentMethod === "CASH" && value.bankAccountId) {
    context.addIssue({
      code: "custom",
      path: ["bankAccountId"],
      message: "A bank account can only be selected for non-cash payments.",
    });
  }
  if (paymentMethodNeedsReference(value.paymentMethod) && !value.externalReference) {
    context.addIssue({
      code: "custom", path: ["externalReference"],
      message: "Enter the transaction id for a transfer.",
    });
  }
});

/** Member submits their own payment for approval, so evidence is their proof. */
export const SubmitSavingPaymentSchema = z.strictObject({
  cycleId: z.uuid(),
  paymentMethod: savingMethod,
  paidAt: z.iso.date(),
  bankAccountId: z.uuid().optional(),
  externalReference: z.string().trim().max(200).optional(),
  evidenceFileId: z.uuid().optional(),
  memberNote: z.string().trim().max(1000).optional(),
  allocations: savingAllocations.optional(),
  futureRoundPayments: futureRoundPayments.optional(),
}).superRefine((value, context) => {
  if (!value.allocations?.length && !value.futureRoundPayments?.length) {
    context.addIssue({ code: "custom", path: ["allocations"], message: "Add a current or future round payment." });
  }
  if (value.paymentMethod === "CASH" && value.bankAccountId) {
    context.addIssue({
      code: "custom",
      path: ["bankAccountId"],
      message: "A bank account can only be selected for non-cash payments.",
    });
  }
  if (!paymentMethodNeedsReference(value.paymentMethod)) return;
  if (!value.externalReference) {
    context.addIssue({
      code: "custom", path: ["externalReference"],
      message: "Enter the transaction id for a transfer.",
    });
  }
  if (!value.evidenceFileId) {
    context.addIssue({
      code: "custom", path: ["evidenceFileId"],
      message: "Attach your screenshot or confirmation paper.",
    });
  }
});

export const ReviewSavingRequestSchema = z.strictObject({
  approved: z.boolean(),
  reviewNote: z.string().trim().max(1000).optional(),
});

export const MarkRoundsMissedSchema = z.strictObject({
  obligationIds: z.array(z.uuid()).min(1).max(60),
  reason: z.string().trim().max(500).optional(),
});

/** Charge a penalty against one saving round. */
export const AddSavingPenaltySchema = z.strictObject({
  amount: amount.optional(),
  reason: z.string().trim().min(1).max(500),
});

export const WaiveSavingPenaltySchema = z.strictObject({
  reason: z.string().trim().min(1).max(500),
});

export const SavingDirectorySchema = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().max(120).default(""),
  standing: z.enum(["ALL", "SETTLED", "OUTSTANDING", "MISSED"]).default("ALL"),
});

/** Hands money to the winner; amount defaults to everything collected and unpaid. */
export const DisbursePayoutSchema = z.strictObject({
  amount: amount.optional(),
  paymentMethod: savingMethod,
  reference: z.string().trim().max(200).optional(),
  evidence: z.string().trim().max(1000).optional(),
  notes: z.string().trim().max(1000).optional(),
  /** Closes the payout even when the pot never filled. */
  finish: z.boolean().optional(),
}).superRefine((value, context) => {
  if (paymentMethodNeedsReference(value.paymentMethod) && !value.reference) {
    context.addIssue({
      code: "custom", path: ["reference"],
      message: "Enter the transaction id for a transfer.",
    });
  }
});

export const SellRoundForIncomeSchema = z.strictObject({
  roundNo: count.optional(),
  buyerPositionNumber: count,
  buyerMemberId: z.uuid(),
  /** Only used when the cycle has no price to buy a round set. */
  amount: z.coerce.string().regex(/^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/).refine(value => Number(value) > 0).optional(),
  notes: z.string().trim().max(1000).optional(),
});
