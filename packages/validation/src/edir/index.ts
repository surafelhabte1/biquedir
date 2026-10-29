/**
 * edir validation schemas.
 *
 * Add schemas here only when an implemented requirement creates
 * a concrete shared validation need.
 */

import { z } from "zod";
const text = (max: number) => z.string().trim().min(1).max(max).refine(v => !/[\u0000-\u001f\u007f]/.test(v));
export const WorkspaceCreate = z.strictObject({ name: text(200) });
export const InitialRules = z.strictObject({ effectiveDate: z.iso.date() });
export const MembershipCreate = z.strictObject({ personId: z.uuid(), joinDate: z.iso.date() });
export const MembershipList = z.strictObject({ limit: z.coerce.number().int().min(1).max(20).default(20), after: z.uuid().optional() });
export const AvailableActionsQuery = z.strictObject({ workspaceId: z.uuid().optional() });
export const FamilyCreate = z.strictObject({ relatedPersonId: z.uuid(), relationshipType: z.enum(["SPOUSE", "CHILD", "FATHER", "MOTHER"]), effectiveFrom: z.iso.date() });
export const FamilyEnd = z.strictObject({ effectiveTo: z.iso.date() });
export const FamilyList = MembershipList;
export const BylawContent = z.strictObject({ title: text(200), body: z.string().trim().min(1).max(50000).refine(v => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v)) });
export const BylawDraftUpdate = BylawContent.extend({ revision: z.number().int().min(1).max(2147483646) });
export const BylawAdopt = z.strictObject({ revision: z.number().int().min(1).max(2147483646), adoptionDate: z.iso.date(), effectiveFrom: z.iso.date() });
export const BylawList = z.strictObject({ limit: z.coerce.number().int().min(1).max(20).default(20), before: z.coerce.number().int().min(1).optional() });
