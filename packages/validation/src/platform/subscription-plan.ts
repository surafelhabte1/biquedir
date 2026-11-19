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
  billingInterval: z.enum(["MONTHLY", "YEARLY", "PER_CYCLE"]),
  priceEtb: money,
  minMemberCount: z.number().int().min(1).max(100000).nullable().optional(),
  memberLimit: z.number().int().min(1).max(100000).nullable(),
  minPoolEtb: money.nullable().optional(),
  maxPoolEtb: money.nullable().optional(),
  participantLimit: z.number().int().min(1).max(100000).nullable(),
  cycleFrequency: z.enum(["MONTHLY_BIWEEKLY", "DAILY_WEEKLY", "CUSTOM"]).nullable().optional(),
  minTenureYears: z.number().int().min(0).max(200).nullable().optional(),
  maxTenureYears: z.number().int().min(0).max(200).nullable().optional(),
  includedSms: z.number().int().min(0).max(1000000).nullable().optional(),
  extraSmsPriceEtb: money.nullable().optional(),
  features: EdirSubscriptionFeaturesSchema.nullable().optional(),
}).superRefine((plan, context) => {
  if (plan.productCode === "EDIR") {
    if (plan.billingInterval === "PER_CYCLE") context.addIssue({ code: "custom", path: ["billingInterval"], message: "EDIR plans must bill monthly or yearly." });
    if (plan.participantLimit !== null) context.addIssue({ code: "custom", path: ["participantLimit"], message: "Participant capacity applies to EQUB plans only." });
    if (plan.minPoolEtb != null || plan.maxPoolEtb != null || plan.cycleFrequency != null) context.addIssue({ code: "custom", path: ["cycleFrequency"], message: "Pool amount and cycle frequency apply to EQUB plans only." });
    if (plan.minMemberCount == null && plan.memberLimit == null) context.addIssue({ code: "custom", path: ["memberLimit"], message: "Set at least one EDIR membership limit; leave the maximum empty for unlimited." });
    if (plan.minMemberCount != null && plan.memberLimit != null && plan.minMemberCount > plan.memberLimit) context.addIssue({ code: "custom", path: ["memberLimit"], message: "Maximum memberships must be at least the minimum." });
    if (plan.features == null) context.addIssue({ code: "custom", path: ["features"], message: "Configure the EDIR features included in this plan." });
  } else {
    if (plan.billingInterval !== "PER_CYCLE") context.addIssue({ code: "custom", path: ["billingInterval"], message: "EQUB plans are billed per cycle." });
    if (plan.memberLimit !== null) context.addIssue({ code: "custom", path: ["memberLimit"], message: "Member capacity applies to EDIR plans only." });
    if (plan.minMemberCount == null || plan.minPoolEtb == null || plan.cycleFrequency == null) context.addIssue({ code: "custom", path: ["minPoolEtb"], message: "Set participant capacity, pool amount range, and cycle frequency for EQUB plans." });
    if (plan.minMemberCount != null && plan.participantLimit != null && plan.minMemberCount > plan.participantLimit) context.addIssue({ code: "custom", path: ["participantLimit"], message: "Maximum participants must be at least the minimum." });
    if (plan.maxPoolEtb != null && plan.minPoolEtb != null && Number(plan.maxPoolEtb) < Number(plan.minPoolEtb)) context.addIssue({ code: "custom", path: ["maxPoolEtb"], message: "Maximum pool amount must be at least the minimum." });
    if (plan.features != null) context.addIssue({ code: "custom", path: ["features"], message: "EDIR feature settings apply to EDIR plans only." });
  }
  if (plan.maxTenureYears != null && plan.minTenureYears != null && plan.maxTenureYears < plan.minTenureYears) context.addIssue({ code: "custom", path: ["maxTenureYears"], message: "Maximum operating age must be at least the minimum." });
});

export type EdirSubscriptionFeatures = z.infer<typeof EdirSubscriptionFeaturesSchema>;

export const SubscriptionPlanStatusSchema = z.enum(["ACTIVE", "ARCHIVED"]);

export const SubscriptionPlanAssignmentSchema = z.strictObject({
  planId: z.uuid(),
});
