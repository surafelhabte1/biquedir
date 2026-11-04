import { z } from "zod";
import { WorkspaceAdministratorSchema } from "../shared/workspace.js";
const text = (max: number) => z.string().trim().min(1).max(max).refine(value => !/[\u0000-\u001f\u007f]/.test(value));
const workspaceName = z.string().trim().min(2).max(200).refine(value => !/[\u0000-\u001f\u007f]/.test(value));
const count = z.number().int().min(1).max(100000);
const amount = z.string().regex(/^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/).refine(value => Number(value) > 0);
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
  allowMultiplePositions: z.boolean().optional(),
  sessionSchedule: text(500).optional(), venue: text(300).optional(), selectionMethod: text(80),
  paymentMethods: z.array(text(80)).min(1).max(10).refine(values => new Set(values).size === values.length),
  eligibilityRules: text(1000).optional(), missedContributionRules: text(1000).optional(), penalties: text(1000).optional(),
  drawOrderRules: text(1000).optional(), payoutConditions: text(1000).optional(), hospitalityContribution: amount.optional(),
  cycleCompletionRules: text(1000).optional(),
}).refine(value => value.expectedTurnCount !== undefined || value.durationPeriods !== undefined, { message: "Duration or expected turns is required." });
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
export const EnrollParticipationSchema = z.strictObject({ personId: z.uuid(), participationNo: count });
export const ActivateCycleSchema = z.strictObject({});
export const PageSchema = z.strictObject({ limit: z.coerce.number().int().min(1).max(50).default(20), cursor: z.uuid().optional() });
