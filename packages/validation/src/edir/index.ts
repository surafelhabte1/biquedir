/**
 * edir validation schemas.
 *
 * Add schemas here only when an implemented requirement creates
 * a concrete shared validation need.
 */

import { z } from "zod";
import {
  EthiopianPhoneSchema,
  WorkspaceAdministratorSchema,
} from "../shared/workspace.ts";
import {
  InstallmentAmountSchema,
  PaymentMethodSchema,
  PaymentMethodValues,
  PaymentRecordingFields,
} from "../finance/index.ts";
import { IdentifierTypeSchema } from "../platform/person.ts";
const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((v) => !/[\u0000-\u001f\u007f]/.test(v));
const workspaceName = z
  .string()
  .trim()
  .min(2)
  .max(200)
  .refine((v) => !/[\u0000-\u001f\u007f]/.test(v));
export const WorkspaceProfileSchema = z.strictObject({
  description: text(1000).optional(),
  administrator: WorkspaceAdministratorSchema.optional(),
});
export const WorkspaceCreate = z.strictObject({
  name: workspaceName,
  profile: WorkspaceProfileSchema.extend({
    administrator: WorkspaceAdministratorSchema,
  }),
});
export const InitialRules = z.strictObject({ effectiveDate: z.iso.date() });
const positiveMoney = z
  .string()
  .regex(/^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/)
  .refine((value) => Number(value) > 0, "Amount must be greater than zero.");
export const ContributionSchedule = z
  .strictObject({
    amount: positiveMoney,
    currency: z.literal("ETB").default("ETB"),
    interval: z.enum(["WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY", "CUSTOM"]),
    customIntervalDays: z.number().int().min(1).max(3650).nullable(),
    effectiveFrom: z.iso.date(),
    firstDueDate: z.iso.date(),
    collectionTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a valid collection time."),
  })
  .superRefine((value, context) => {
    if (value.interval === "CUSTOM" && value.customIntervalDays === null) {
      context.addIssue({
        code: "custom",
        path: ["customIntervalDays"],
        message: "Enter how many days are in the custom interval.",
      });
    }
    if (value.interval !== "CUSTOM" && value.customIntervalDays !== null) {
      context.addIssue({
        code: "custom",
        path: ["customIntervalDays"],
        message:
          "Custom interval days apply only to a custom collection interval.",
      });
    }
    if (value.firstDueDate < value.effectiveFrom) {
      context.addIssue({
        code: "custom",
        path: ["firstDueDate"],
        message:
          "The first payment date cannot be before the schedule effective date.",
      });
    }
  });
const amountMap = <T extends string>(keys: readonly T[]) =>
  z.strictObject(
    Object.fromEntries(keys.map((key) => [key, positiveMoney])) as Record<
      T,
      typeof positiveMoney
    >,
  );
export const EdirFixedAmountSettings = z.strictObject({
  contributionAmount: positiveMoney,
  obligationAmounts: amountMap([
    "PENALTY",
    "ACCIDENT",
    "DONATION",
    "EVENT",
    "OTHER",
  ] as const),
  penaltyAmounts: amountMap([
    "RULE_VIOLATION",
    "MEETING_ABSENCE",
    "LATE_CONTRIBUTION",
    "OTHER",
  ] as const),
  supportAmounts: amountMap([
    "HEAD_OF_HOUSEHOLD",
    "SPOUSE",
    "CHILD",
    "FATHER",
    "MOTHER",
  ] as const),
  customObligationAmounts: z
    .array(
      z.strictObject({
        id: z.uuid(),
        name: z.string().trim().min(2).max(100),
        amount: positiveMoney,
      }),
    )
    .max(100)
    .refine(
      (items) => new Set(items.map((item) => item.id)).size === items.length,
      "Custom obligation type IDs must be unique.",
    ),
  customPenaltyAmounts: z
    .array(
      z.strictObject({
        id: z.uuid(),
        name: z.string().trim().min(2).max(100),
        amount: positiveMoney,
      }),
    )
    .max(100)
    .refine(
      (items) => new Set(items.map((item) => item.id)).size === items.length,
      "Custom penalty type IDs must be unique.",
    ),
  customSupportAmounts: z
    .array(
      z.strictObject({
        id: z.uuid(),
        name: z.string().trim().min(2).max(100),
        amount: positiveMoney,
      }),
    )
    .max(100)
    .refine(
      (items) => new Set(items.map((item) => item.id)).size === items.length,
      "Custom support relationship IDs must be unique.",
    ),
});
export const EdirFixedAmountSettingsSectionUpdate = z.discriminatedUnion(
  "section",
  [
    z.strictObject({
      section: z.literal("contribution"),
      contributionAmount: positiveMoney,
    }),
    z.strictObject({
      section: z.literal("obligations"),
      obligationAmounts: amountMap([
        "PENALTY",
        "ACCIDENT",
        "DONATION",
        "EVENT",
        "OTHER",
      ] as const),
      customObligationAmounts: z
        .array(
          z.strictObject({
            id: z.uuid(),
            name: z.string().trim().min(2).max(100),
            amount: positiveMoney,
          }),
        )
        .max(100),
    }),
    z.strictObject({
      section: z.literal("penalties"),
      penaltyAmounts: amountMap([
        "RULE_VIOLATION",
        "MEETING_ABSENCE",
        "LATE_CONTRIBUTION",
        "OTHER",
      ] as const),
      customPenaltyAmounts: z
        .array(
          z.strictObject({
            id: z.uuid(),
            name: z.string().trim().min(2).max(100),
            amount: positiveMoney,
          }),
        )
        .max(100),
    }),
    z.strictObject({
      section: z.literal("support"),
      supportAmounts: amountMap([
        "HEAD_OF_HOUSEHOLD",
        "SPOUSE",
        "CHILD",
        "FATHER",
        "MOTHER",
      ] as const),
      customSupportAmounts: z
        .array(
          z.strictObject({
            id: z.uuid(),
            name: z.string().trim().min(2).max(100),
            amount: positiveMoney,
          }),
        )
        .max(100),
    }),
  ],
);
export const OneOffObligationCreate = z.strictObject({
  membershipIds: z
    .array(z.uuid())
    .min(1)
    .max(20000)
    .refine(
      (ids) => new Set(ids).size === ids.length,
      "Remove duplicate members from the selection.",
    ),
  type: z.enum(["PENALTY", "ACCIDENT", "DONATION", "EVENT", "OTHER"]),
  customAmountId: z.uuid().optional(),
  customAmountGroup: z.enum(["OBLIGATION", "PENALTY"]).optional(),
  reason: z
    .string()
    .trim()
    .min(3)
    .max(1000)
    .refine((v) => !/[\u0000-\u001f\u007f]/.test(v)),
  amount: positiveMoney,
  currency: z.literal("ETB").default("ETB"),
  dueDate: z.iso.date(),
});
/** Cash is handed over in person; the two transfers cover every remote channel. */
export const ContributionPaymentMethods = PaymentMethodValues;
export const ContributionPaymentCreate = z.strictObject({
  ...PaymentRecordingFields,
  membershipId: z.uuid(),
  obligationId: z.uuid(),
  amount: InstallmentAmountSchema,
  currency: z.literal("ETB").default("ETB"),
  paidAt: z.iso.datetime({ offset: true }),
});
export const MemberPaymentRequestCreate = z.strictObject({
  ...PaymentRecordingFields,
  obligationId: z.uuid(),
  amount: InstallmentAmountSchema,
  paidAt: z.iso.datetime({ offset: true }),
  memberNote: z.string().trim().max(1000).optional().default(""),
});
const optionalText = (max: number) =>
  z.string().trim().max(max).optional().default("");
export const MeetingSchedule = z.strictObject({
  title: z.string().trim().min(2).max(200),
  meetingType: z.enum(["GENERAL_ASSEMBLY", "COMMITTEE", "SPECIAL", "OTHER"]),
  scheduledAt: z.iso.datetime({ offset: true }),
  location: optionalText(300),
  agenda: optionalText(5000),
  notifyMembers: z.boolean().default(true),
  membershipIds: z
    .array(z.uuid())
    .min(1)
    .max(20000)
    .refine(
      (ids) => new Set(ids).size === ids.length,
      "Remove duplicate members from the selection.",
    ),
});
export const MeetingAttendance = z.strictObject({
  heldAt: z.iso.datetime({ offset: true }).optional(),
  attendance: z
    .array(
      z.strictObject({
        membershipId: z.uuid(),
        status: z.enum(["PRESENT", "ABSENT", "EXCUSED"]),
      }),
    )
    .min(1)
    .max(20000)
    .refine(
      (rows) =>
        new Set(rows.map((row) => row.membershipId)).size === rows.length,
      "Each member can be recorded only once.",
    ),
});
export const GovernanceDecisionCreate = z.strictObject({
  meetingId: z.uuid().optional(),
  decisionType: z.string().trim().min(2).max(120),
  decisionText: z.string().trim().min(3).max(10000),
  effectiveDate: z.iso.date().optional(),
});
export const CommitteeCreate = z.strictObject({
  name: z.string().trim().min(2).max(200),
  effectiveFrom: z.iso.date(),
});
export const OfficeHolderAssign = z.strictObject({
  committeeId: z.uuid().optional(),
  membershipId: z.uuid(),
  officeCode: z.string().trim().min(2).max(120),
  effectiveFrom: z.iso.date(),
});
export const OfficeHolderEnd = z.strictObject({ effectiveTo: z.iso.date() });
export const PaymentRequestReview = z.strictObject({
  decision: z.enum(["APPROVED", "REJECTED"]),
  reviewNote: z.string().trim().max(1000).optional().default(""),
});
export const BenefitDeathEventCreate = z.strictObject({
  membershipId: z.uuid(),
  subjectUserId: z.uuid(),
  dateOfDeath: z.iso
    .date()
    .refine(
      (value) => value <= new Date().toISOString().slice(0, 10),
      "Date of death must be today or earlier.",
    ),
  description: optionalText(2000),
});
export const BenefitSupportCreate = z.strictObject({
  ...PaymentRecordingFields,
  amount: InstallmentAmountSchema,
  customSupportAmountId: z.uuid().optional(),
  paymentMethod: PaymentMethodSchema.default("CASH"),
  currency: z.literal("ETB").default("ETB"),
  note: optionalText(1000),
});
export const BenefitActivityTypes = [
  "COOKING",
  "SERVING",
  "CLEANUP",
  "TRANSPORT",
  "SETUP",
  "OTHER",
] as const;
export const BenefitAssistanceCreate = z
  .strictObject({
    assignments: z
      .array(
        z.strictObject({
          membershipId: z.uuid(),
          role: z.enum(["COORDINATOR", "MEMBER"]),
        }),
      )
      .min(1)
      .max(20000)
      .refine(
        (rows) =>
          new Set(rows.map((row) => row.membershipId)).size === rows.length,
        "Each member can be assigned only once.",
      ),
    activityType: z.enum(BenefitActivityTypes),
    scheduledDate: z.iso.datetime({ offset: true }),
    note: optionalText(500),
  })
  .superRefine((value, context) => {
    if (value.activityType === "OTHER" && !value.note) {
      context.addIssue({
        code: "custom",
        path: ["note"],
        message: "Describe the other activity.",
      });
    }
  });
export const FinancialEntryCreate = z
  .strictObject({
    direction: z.enum(["INCOME", "EXPENSE"]),
    category: z.enum([
      "DONATION",
      "GRANT",
      "OTHER_INCOME",
      "BENEFIT_SUPPORT",
      "MEETING",
      "OPERATIONS",
      "OTHER_EXPENSE",
    ]),
    paymentMethod: PaymentMethodSchema,
    evidenceFileId: z.uuid().optional().nullable(),
    description: z
      .string()
      .trim()
      .min(2)
      .max(500)
      .refine((v) => !/[\u0000-\u001f\u007f]/.test(v)),
    amount: positiveMoney,
    occurredAt: z.iso.datetime({ offset: true }),
    reference: z.string().trim().max(200).optional().default(""),
  })
  .superRefine((entry, context) => {
    const incomeCategories = ["DONATION", "GRANT", "OTHER_INCOME"];
    if (
      (entry.direction === "INCOME") !==
      incomeCategories.includes(entry.category)
    ) {
      context.addIssue({
        code: "custom",
        path: ["category"],
        message: "Choose a category that matches the transaction direction.",
      });
    }
    if (entry.paymentMethod !== "CASH" && !entry.evidenceFileId) {
      context.addIssue({
        code: "custom",
        path: ["evidenceFileId"],
        message: "Upload a document for non-cash transactions.",
      });
    }
  });
export const CustomSetting = z.strictObject({
  sequenceNo: z
    .string()
    .transform((value) =>
      value
        .normalize("NFC")
        .replace(/\p{Cf}/gu, "")
        .replace(/[\u00AD\u2010-\u2015\u2212-]/g, "-")
        .trim(),
    )
    .refine(
      (value) =>
        [...value].length > 0 &&
        [...value].length <= 32 &&
        /^[\p{L}\p{M}\p{N}\u1200-\u137F]+(?:-[\p{L}\p{M}\p{N}\u1200-\u137F]+)*$/u.test(
          value,
        ),
    )
    .transform((value) => value.toUpperCase()),
  name: z
    .string()
    .trim()
    .min(2)
    .max(160)
    .refine((v) => !/[\u0000-\u001f\u007f]/.test(v)),
  description: z
    .string()
    .trim()
    .max(1000)
    .refine((v) => !/[\u0000-\u001f\u007f]/.test(v))
    .optional()
    .default(""),
  value: z
    .string()
    .trim()
    .min(1)
    .max(5000)
    .refine((v) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v)),
});
export const CustomSettingCreate = CustomSetting;
export const CustomSettingUpdate = CustomSettingCreate.extend({
  revision: z.number().int().positive(),
});
export const CustomSettingImport = z.strictObject({
  rules: z.array(CustomSetting).min(1).max(500),
});
/**
 * The offices a member can hold here, plus MEMBER for holding none. Case is
 * normalized because a form sends the written word and the role table stores the
 * code.
 */
export const MembershipRole = z
  .string()
  .trim()
  .transform((value) => value.toUpperCase())
  .pipe(z.enum(["CHAIRPERSON", "SECRETARY", "COLLECTOR", "MEMBER"]));

/** A joining date is for members brought over from an existing register; someone
    registered here joins on the day it is recorded. */
export const MembershipCreate = z.strictObject({
  userId: z.uuid(),
  joinDate: z.iso.date().optional(),
  role: MembershipRole.optional(),
});
/** Kept as a name callers already use; the kinds themselves are platform-level. */
export const MemberIdentifierTypeSchema = IdentifierTypeSchema;
const identifierValue = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .refine((v) => !/[\u0000-\u001f\u007f]/.test(v));
/**
 * The same details a member gives in either product: one written name rather
 * than three boxes, and an identifier only where there is one to record.
 */
export const MemberPersonCreate = z
  .strictObject({
    name: text(200),
    phone: EthiopianPhoneSchema,
    alternatePhone: EthiopianPhoneSchema.optional(),
    email: text(254).pipe(z.email()).optional(),
    identityType: MemberIdentifierTypeSchema.optional(),
    identityValue: identifierValue.optional(),
    role: MembershipRole.optional(),
  })
  .superRefine((value, context) => {
    // An identifier is one fact in two boxes, so neither stands alone.
    if (
      (value.identityType === undefined) !==
      (value.identityValue === undefined)
    ) {
      context.addIssue({
        code: "custom",
        path: [
          value.identityType === undefined ? "identityType" : "identityValue",
        ],
        message: "Give both the identifier type and its value, or neither.",
      });
    }
  });
export const MemberRegistrationCreate = MemberPersonCreate;
/** Editing a member changes the same details registering one collects: one
    written name, the numbers, the office and an optional identifier. Email stays
    accepted for a platform administrator even though officers do not see it. */
export const MembershipUpdate = z
  .strictObject({
    name: text(200).optional(),
    role: MembershipRole.optional(),
    status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
    phone: EthiopianPhoneSchema.nullable().optional(),
    alternatePhone: EthiopianPhoneSchema.nullable().optional(),
    email: z.email().nullable().optional(),
    identityType: MemberIdentifierTypeSchema.nullable().optional(),
    identityValue: identifierValue.nullable().optional(),
  })
  .refine(
    (value) => Object.keys(value).length > 0,
    "Provide at least one member field to update.",
  )
  .refine(
    (value) =>
      Object.hasOwn(value, "identityType") ===
        Object.hasOwn(value, "identityValue") &&
      (!Object.hasOwn(value, "identityType") ||
        (value.identityType === null) === (value.identityValue === null)),
    "Identifier type and value must be updated together.",
  );
export const MembershipList = z.strictObject({
  limit: z.coerce.number().int().min(1).max(20).default(20),
  after: z.uuid().optional(),
  page: z.coerce.number().int().min(1).optional(),
}).refine((value) => !(value.after && value.page), {
  message: "Choose either cursor or page pagination.",
});
export const AvailableActionsQuery = z.strictObject({
  workspaceId: z.uuid().optional(),
});
const FamilyRelationshipFields = {
  relationshipType: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .refine(
      (value) =>
        ["SPOUSE", "CHILD", "FATHER", "MOTHER"].includes(value) ||
        /^CUSTOM_SUPPORT:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          value,
        ),
      "Choose a valid family relationship type.",
    ),
  effectiveFrom: z.iso.date(),
};
export const FamilyCreate = z.union([
  z.strictObject({ ...FamilyRelationshipFields, relatedUserId: z.uuid() }),
  z.strictObject({ ...FamilyRelationshipFields, relatedPersonName: text(300) }),
]);
export const FamilyEnd = z.strictObject({ effectiveTo: z.iso.date() });
export const FamilyStatus = z.strictObject({
  status: z.enum(["ALIVE", "DECEASED"]),
});
export const FamilyList = MembershipList;
export const FamilyRelationshipRequestCreate = z.strictObject({
  membershipId: z.uuid(),
  requests: z
    .array(
      z.strictObject({
        relatedPersonName: text(300),
        relationshipType: z.union([
          z.enum(["SPOUSE", "CHILD", "FATHER", "MOTHER"]),
          z
            .string()
            .regex(
              /^CUSTOM_SUPPORT:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
            ),
        ]),
        effectiveFrom: z.iso.date(),
      }),
    )
    .min(1)
    .max(25),
});
export const FamilyRelationshipRequestDecision = z.strictObject({
  decision: z.enum(["APPROVED", "REJECTED"]),
  reviewNote: z.string().trim().max(1000).optional(),
});
export const BylawContent = z.strictObject({
  title: text(200),
  body: z
    .string()
    .trim()
    .min(1)
    .max(50000)
    .refine((v) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v)),
});
export const BylawDraftUpdate = BylawContent.extend({
  revision: z.number().int().min(1).max(2147483646),
});
export const BylawAdopt = z.strictObject({
  revision: z.number().int().min(1).max(2147483646),
  adoptionDate: z.iso.date(),
  effectiveFrom: z.iso.date(),
});
export const BylawList = z.strictObject({
  limit: z.coerce.number().int().min(1).max(20).default(20),
  before: z.coerce.number().int().min(1).optional(),
});
