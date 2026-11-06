import { z } from "zod";
import { WorkspaceAdministratorSchema } from "../shared/workspace.ts";
const text = (max: number) => z.string().trim().min(1).max(max).refine(value => !/[\u0000-\u001f\u007f]/.test(value));
const workspaceName = z.string().trim().min(2).max(200).refine(value => !/[\u0000-\u001f\u007f]/.test(value));
const count = z.number().int().min(1).max(100000);
const amount = z.string().regex(/^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/).refine(value => Number(value) > 0);
/** Interval, in days, for each named saving frequency. CUSTOM supplies its own interval. */
export const FrequencyIntervalDays: Record<string, number> = {
  DAILY: 1, WEEKLY: 7, BIWEEKLY: 14, TRIWEEKLY: 21, MONTHLY: 30, BIMONTHLY: 60, QUARTERLY: 90,
};
export const ProfileSchema = z.strictObject({
  venue: text(300).optional(),
  sessionSchedule: text(500).optional(),
  description: text(1000).optional(),
  administrator: WorkspaceAdministratorSchema.optional(),
});
export const RulesSchema = z.strictObject({
  contributionAmount: amount, currency: z.string().regex(/^[A-Z]{3}$/).default("ETB"),
  frequencyCode: text(80), frequencyIntervalDays: count.optional(),
  expectedTurnCount: count.optional(), durationPeriods: count.optional(), memberCapacity: count.optional(),
  allowMultiplePositions: z.boolean().default(true),
  sessionSchedule: text(500).optional(),
  meetingDay: z.enum(["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"]).optional(),
  meetingTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  venue: text(300).optional(), selectionMethod: text(80).optional(),
  paymentMethods: z.array(text(80)).min(1).max(10).refine(values => new Set(values).size === values.length).optional(),
  eligibilityRules: text(1000).optional(), missedContributionRules: text(1000).optional(), penalties: text(1000).optional(),
  drawOrderRules: text(1000).optional(), payoutConditions: text(1000).optional(), hospitalityContribution: amount.optional(),
  cycleCompletionRules: text(1000).optional(),
}).superRefine((value, context) => {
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
export const ConfigureCycleSchema = z.strictObject({ rules: RulesSchema });
export const ReadyCycleSchema = z.strictObject({});
const fraction = z.number().gt(0).max(100);
const CoParticipantInputSchema = z.strictObject({ personId: z.uuid(), contributionFraction: fraction });
export const EnrollParticipationSchema = z.strictObject({
  personId: z.uuid(),
  participationNo: count.optional(),
  contributionFraction: fraction.default(1),
  coParticipants: z.array(CoParticipantInputSchema).max(99).optional(),
});
export const AssignParticipationPositionSchema = z.strictObject({ participationNo: count });
export const AddCoParticipantSchema = z.strictObject({ personId: z.uuid(), contributionFraction: fraction });
export const UpdateCoParticipantFractionSchema = z.strictObject({ contributionFraction: fraction });
export const ActivateCycleSchema = z.strictObject({});
export const PageSchema = z.strictObject({ limit: z.coerce.number().int().min(1).max(50).default(20), cursor: z.uuid().optional() });
export const ParticipantDirectorySchema = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().max(120).default(""),
  status: z.enum(["ALL", "ACTIVE", "WITHDRAWN"]).default("ALL"),
  payoutStatus: z.enum(["ALL", "NOT_SCHEDULED", "ORDER_ASSIGNED", "AUTHORIZED", "PARTIALLY_PAID", "PAID"]).default("ALL"),
});

export const UpdateParticipantProfileSchema = z.strictObject({
  name: text(200),
  phone: z.string().trim().max(40).nullable().optional(),
  email: z.string().trim().email().max(120).or(z.literal("")).nullable().optional(),
  role: z.string().trim().max(50).nullable().optional(),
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

export const SellRoundForIncomeSchema = z.strictObject({
  buyerPositionNumber: count,
  buyerMemberId: z.uuid(),
  amount: z.coerce.string().regex(/^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/).refine(value => Number(value) > 0),
  notes: z.string().trim().max(1000).optional(),
});
