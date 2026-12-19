import { z } from "zod";

/** Canonical labels shared by the plan editor and subscription views. */
export const EDIR_SUBSCRIPTION_FEATURE_CATALOG = [
  { key: "penaltyAndRegularFeeTracking", label: "Penalty and regular fee tracking" },
  { key: "fullTreasury", label: "Full income and expense Audit" },
  { key: "deathPayoutTracking", label: "Death payout tracking" },
  { key: "budgetForecasting", label: "Budget forecasting" },
  { key: "monthlyCollectionReports", label: "Monthly collection reports" },
  { key: "assemblyReports", label: "Assembly reports" },
  { key: "customCommitteeReports", label: "Custom committee reports" },
  { key: "basicAuditHistory", label: "Basic audit history" },
  { key: "immutableFinancialHistory", label: "Immutable financial history" },
  { key: "forensicAuditHistory", label: "Forensic audit history" },
  { key: "selfServiceImport", label: "Self-service member import" },
  { key: "urgentFuneralBroadcasts", label: "Urgent funeral broadcasts" },
] as const;

const money = z.string().trim().regex(/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/, "Enter a non-negative ETB amount with up to two decimal places.");
const smsRate = z.string().trim().regex(/^(?:0|[1-9]\d{0,9})(?:\.\d{1,4})?$/, "Enter a non-negative SMS rate with up to four decimal places.");

export const SubscriptionAddonPricingSchema = z.strictObject({
  edirAdditionalMemberMonthlyEtb: money.nullable(),
  edirAdditionalMemberYearlyEtb: money.nullable(),
  edirAdditionalSmsPriceEtb: smsRate.nullable(),
  equbAdditionalParticipantEtb: money.nullable(),
  equbAdditionalSmsPriceEtb: smsRate.nullable(),
});

export const EdirSubscriptionFeaturesSchema = z.strictObject({
  duesAndFines: z.boolean(),
  fullTreasury: z.boolean(),
  multiAccountTreasury: z.boolean(),
  penaltyAndRegularFeeTracking: z.boolean(),
  deathPayoutTracking: z.boolean(),
  assetMaintenanceTracking: z.boolean(),
  interEdirLiabilityInvoices: z.boolean(),
  budgetForecasting: z.boolean(),
  monthlyCollectionReports: z.boolean(),
  assemblyReports: z.boolean(),
  customCommitteeReports: z.boolean(),
  basicAuditHistory: z.boolean(),
  immutableFinancialHistory: z.boolean(),
  forensicAuditHistory: z.boolean(),
  selfServiceImport: z.boolean(),
  assistedImport: z.boolean(),
  basicSms: z.boolean(),
  duesAndMourningAlerts: z.boolean(),
  urgentFuneralBroadcasts: z.boolean(),
  customSenderId: z.boolean(),
  auditRetentionDays: z.number().int().positive().nullable(),
});

export const SubscriptionPlanSchema = z.strictObject({
  productCode: z.enum(["EDIR", "EQUB"]),
  tierName: z.string().trim().min(2).max(80).nullable().optional(),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(500).optional(),
  billingInterval: z.enum(["MONTHLY", "QUARTERLY", "SEMI_ANNUAL", "YEARLY", "PER_CYCLE"]),
  priceEtb: money,
  memberLimit: z.number().int().min(1).max(100000).nullable(),
  maxPoolEtb: money.nullable().optional(),
  participantLimit: z.number().int().min(1).max(100000).nullable(),
  cycleFrequency: z.enum(["MONTHLY_BIWEEKLY", "DAILY_WEEKLY", "CUSTOM"]).nullable().optional(),
  maxTenureYears: z.number().int().min(0).max(200).nullable().optional(),
  includedSms: z.number().int().min(0).max(1000000).nullable().optional(),
  features: EdirSubscriptionFeaturesSchema.nullable().optional(),
}).superRefine((plan, context) => {
  if (plan.productCode === "EDIR") {
    if (plan.billingInterval === "PER_CYCLE") context.addIssue({ code: "custom", path: ["billingInterval"], message: "EDIR plans must bill monthly, every 3 months, every 6 months or yearly." });
    if (plan.participantLimit !== null) context.addIssue({ code: "custom", path: ["participantLimit"], message: "Participant capacity applies to EQUB plans only." });
    if (plan.maxPoolEtb != null || plan.cycleFrequency != null) context.addIssue({ code: "custom", path: ["cycleFrequency"], message: "Pool amount and cycle frequency apply to EQUB plans only." });
    if (plan.features == null) context.addIssue({ code: "custom", path: ["features"], message: "Configure the EDIR features included in this plan." });
  } else {
    if (plan.billingInterval !== "PER_CYCLE") context.addIssue({ code: "custom", path: ["billingInterval"], message: "EQUB plans are billed per cycle." });
    if (plan.includedSms == null) context.addIssue({ code: "custom", path: ["includedSms"], message: "Set the SMS allowance for this EQUB cycle." });
    if (plan.memberLimit !== null) context.addIssue({ code: "custom", path: ["memberLimit"], message: "Member capacity applies to EDIR plans only." });
    if (plan.cycleFrequency == null) context.addIssue({ code: "custom", path: ["cycleFrequency"], message: "Set the cycle frequency for this EQUB plan." });
    if (plan.features != null) context.addIssue({ code: "custom", path: ["features"], message: "EDIR feature settings apply to EDIR plans only." });
  }
});

export type EdirSubscriptionFeatures = z.infer<typeof EdirSubscriptionFeaturesSchema>;

export const SubscriptionPlanStatusSchema = z.enum(["ACTIVE", "ARCHIVED"]);

export const SubscriptionPlanAssignmentSchema = z.strictObject({
  planId: z.uuid(),
  billingMode: z.enum(["PER_CYCLE", "PER_ROUND"]).optional().default("PER_CYCLE"),
});

export const SubscriptionPlanRequestSchema = z.strictObject({
  productCode: z.enum(["EDIR", "EQUB"]),
  requestType: z.enum(["PLAN_CHANGE", "CAPACITY_ADDON", "RENEWAL"]).default("PLAN_CHANGE"),
  workspaceId: z.uuid(),
  cycleId: z.uuid().optional(),
  planId: z.uuid(),
  billingMode: z.enum(["PER_CYCLE", "PER_ROUND"]).default("PER_CYCLE"),
  memberCapacityAdded: z.number().int().min(0).max(100000).default(0),
  participantCapacityAdded: z.number().int().min(0).max(100000).default(0),
  smsCapacityAdded: z.number().int().min(0).max(1000000).default(0),
  paymentMethod: z.enum(["CASH", "MOBILE_TRANSFER", "BRANCH_TRANSFER"]),
  paymentDate: z.iso.date(),
  paymentReference: z.string().trim().max(200).optional(),
  evidenceFileId: z.uuid().optional(),
  note: z.string().trim().max(500).optional(),
}).superRefine((request, context) => {
  if (request.productCode === "EDIR" && request.cycleId) {
    context.addIssue({ code: "custom", path: ["cycleId"], message: "EDIR plan requests apply to a workspace, not a cycle." });
  }
  if (request.productCode === "EQUB" && !request.cycleId) {
    context.addIssue({ code: "custom", path: ["cycleId"], message: "Choose the EQUB cycle for this plan request." });
  }
  if (request.productCode === "EDIR" && request.billingMode !== "PER_CYCLE") {
    context.addIssue({ code: "custom", path: ["billingMode"], message: "EDIR plans are billed monthly or yearly." });
  }
  if (request.requestType === "PLAN_CHANGE" && (request.memberCapacityAdded || request.participantCapacityAdded || request.smsCapacityAdded)) {
    context.addIssue({ code: "custom", path: ["requestType"], message: "Plan changes cannot include capacity add-ons." });
  }
  if (request.requestType === "RENEWAL") {
    if (request.productCode !== "EDIR") context.addIssue({ code: "custom", path: ["requestType"], message: "Plan renewal applies only to EDIR. EQUB plans cover one cycle." });
    if (request.memberCapacityAdded || request.participantCapacityAdded || request.smsCapacityAdded) context.addIssue({ code: "custom", path: ["requestType"], message: "A renewal cannot include capacity add-ons." });
  }
  if (request.requestType === "CAPACITY_ADDON") {
    if (request.memberCapacityAdded + request.participantCapacityAdded + request.smsCapacityAdded < 1) {
      context.addIssue({ code: "custom", path: ["memberCapacityAdded"], message: "Choose at least one capacity increase." });
    }
    if (request.productCode === "EDIR" && request.participantCapacityAdded > 0) {
      context.addIssue({ code: "custom", path: ["participantCapacityAdded"], message: "Participant capacity applies to EQUB only." });
    }
    if (request.productCode === "EQUB" && request.memberCapacityAdded > 0) {
      context.addIssue({ code: "custom", path: ["memberCapacityAdded"], message: "Member capacity applies to EDIR only." });
    }
  }
});
