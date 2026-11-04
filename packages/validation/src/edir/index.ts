/**
 * edir validation schemas.
 *
 * Add schemas here only when an implemented requirement creates
 * a concrete shared validation need.
 */

import { z } from "zod";
import { EthiopianPhoneSchema, WorkspaceAdministratorSchema } from "../shared/workspace.js";
const text = (max: number) => z.string().trim().min(1).max(max).refine(v => !/[\u0000-\u001f\u007f]/.test(v));
const workspaceName = z.string().trim().min(2).max(200).refine(v => !/[\u0000-\u001f\u007f]/.test(v));
export const WorkspaceProfileSchema = z.strictObject({
  description: text(1000).optional(),
  administrator: WorkspaceAdministratorSchema.optional(),
});
export const WorkspaceCreate = z.strictObject({
  name: workspaceName,
  profile: WorkspaceProfileSchema.extend({ administrator: WorkspaceAdministratorSchema }),
});
export const InitialRules = z.strictObject({ effectiveDate: z.iso.date() });
export const MembershipCreate = z.strictObject({ personId: z.uuid(), joinDate: z.iso.date() });
export const MemberIdentifierTypeSchema = z.enum(["National ID", "Driver licence", "Passport"]);
const identifierValue = z.string().trim().min(1).max(200).refine(v => !/[\u0000-\u001f\u007f]/.test(v));
export const MemberPersonCreate = z.strictObject({
  givenName: text(200),
  fatherName: text(200),
  grandfatherName: text(200),
  phone: EthiopianPhoneSchema,
  identityType: MemberIdentifierTypeSchema,
  identityValue: identifierValue,
});
export const MemberRegistrationCreate = MemberPersonCreate.extend({
  joinDate: z.iso.date(),
});
export const MembershipUpdate = z.strictObject({
  givenName: text(200),
  fatherName: text(200),
  grandfatherName: text(200),
  phone: EthiopianPhoneSchema,
  identityType: MemberIdentifierTypeSchema,
  identityValue: identifierValue,
});
export const MembershipList = z.strictObject({ limit: z.coerce.number().int().min(1).max(20).default(20), after: z.uuid().optional() });
export const AvailableActionsQuery = z.strictObject({ workspaceId: z.uuid().optional() });
const FamilyRelationshipFields = {
  relationshipType: z.enum(["SPOUSE", "CHILD", "FATHER", "MOTHER"]),
  effectiveFrom: z.iso.date(),
};
export const FamilyCreate = z.union([
  z.strictObject({ ...FamilyRelationshipFields, relatedPersonId: z.uuid() }),
  z.strictObject({ ...FamilyRelationshipFields, relatedPersonName: text(300) }),
]);
export const FamilyEnd = z.strictObject({ effectiveTo: z.iso.date() });
export const FamilyStatus = z.strictObject({ status: z.enum(["ACTIVE", "SUSPENDED"]) });
export const FamilyList = MembershipList;
export const BylawContent = z.strictObject({ title: text(200), body: z.string().trim().min(1).max(50000).refine(v => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v)) });
export const BylawDraftUpdate = BylawContent.extend({ revision: z.number().int().min(1).max(2147483646) });
export const BylawAdopt = z.strictObject({ revision: z.number().int().min(1).max(2147483646), adoptionDate: z.iso.date(), effectiveFrom: z.iso.date() });
export const BylawList = z.strictObject({ limit: z.coerce.number().int().min(1).max(20).default(20), before: z.coerce.number().int().min(1).optional() });
