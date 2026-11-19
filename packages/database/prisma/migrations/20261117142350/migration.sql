/*
  Warnings:

  - The primary key for the `payout_authorization` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - You are about to drop the column `authorization_id` on the `payout_authorization` table. All the data in the column will be lost.
  - You are about to drop the column `authorized` on the `payout_authorization` table. All the data in the column will be lost.
  - You are about to drop the column `authorized_by` on the `payout_authorization` table. All the data in the column will be lost.
  - You are about to drop the column `created_at` on the `payout_authorization` table. All the data in the column will be lost.
  - You are about to drop the column `notes` on the `payout_authorization` table. All the data in the column will be lost.
  - You are about to drop the column `payout_id` on the `payout_authorization` table. All the data in the column will be lost.
  - The primary key for the `payout_fulfillment` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - You are about to drop the column `amount` on the `payout_fulfillment` table. All the data in the column will be lost.
  - You are about to drop the column `fulfilled` on the `payout_fulfillment` table. All the data in the column will be lost.
  - You are about to drop the column `fulfilled_by` on the `payout_fulfillment` table. All the data in the column will be lost.
  - You are about to drop the column `fulfillment_id` on the `payout_fulfillment` table. All the data in the column will be lost.
  - You are about to drop the column `notes` on the `payout_fulfillment` table. All the data in the column will be lost.
  - You are about to drop the column `payment_evidence` on the `payout_fulfillment` table. All the data in the column will be lost.
  - You are about to drop the column `payment_method` on the `payout_fulfillment` table. All the data in the column will be lost.
  - You are about to drop the column `payment_reference` on the `payout_fulfillment` table. All the data in the column will be lost.
  - You are about to drop the column `payout_id` on the `payout_fulfillment` table. All the data in the column will be lost.
  - You are about to drop the `payout` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `round_buy_request` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `turn_transfer` table. If the table is not empty, all the data it contains will be lost.
  - Made the column `requester_user_id` on table `family_relationship_request` required. This step will fail if there are existing NULL values in that column.
  - Made the column `related_user_id` on table `relationship` required. This step will fail if there are existing NULL values in that column.
  - Made the column `approval_status` on table `cycle_expense` required. This step will fail if there are existing NULL values in that column.
  - Added the required column `approver_user_id` to the `payout_authorization` table without a default value. This is not possible if the table is not empty.
  - Added the required column `authorized_amount` to the `payout_authorization` table without a default value. This is not possible if the table is not empty.
  - Added the required column `cycle_participation_id` to the `payout_authorization` table without a default value. This is not possible if the table is not empty.
  - Added the required column `equb_cycle_id` to the `payout_authorization` table without a default value. This is not possible if the table is not empty.
  - Added the required column `equb_turn_assignment_id` to the `payout_authorization` table without a default value. This is not possible if the table is not empty.
  - Added the required column `status` to the `payout_authorization` table without a default value. This is not possible if the table is not empty.
  - Added the required column `fulfilled_amount` to the `payout_fulfillment` table without a default value. This is not possible if the table is not empty.
  - Added the required column `payout_authorization_id` to the `payout_fulfillment` table without a default value. This is not possible if the table is not empty.
  - Added the required column `status` to the `payout_fulfillment` table without a default value. This is not possible if the table is not empty.
  - Made the column `submitted_by_user_id` on table `saving_payment_request` required. This step will fail if there are existing NULL values in that column.

*/
-- DropForeignKey
ALTER TABLE "audit"."audit_access_record" DROP CONSTRAINT IF EXISTS "audit_access_record_support_case_id_fkey";

-- DropForeignKey
ALTER TABLE "audit"."audit_access_record" DROP CONSTRAINT IF EXISTS "audit_access_record_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "audit"."audit_access_record" DROP CONSTRAINT IF EXISTS "audit_access_record_user_id_fkey";

-- DropForeignKey
ALTER TABLE "audit"."audit_event" DROP CONSTRAINT IF EXISTS "audit_event_actor_user_id_fkey";

-- DropForeignKey
ALTER TABLE "audit"."audit_event" DROP CONSTRAINT IF EXISTS "audit_event_effective_actor_user_id_fkey";

-- DropForeignKey
ALTER TABLE "audit"."audit_event" DROP CONSTRAINT IF EXISTS "audit_event_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "audit"."trust_event" DROP CONSTRAINT IF EXISTS "trust_event_audit_event_id_fkey";

-- DropForeignKey
ALTER TABLE "audit"."trust_event" DROP CONSTRAINT IF EXISTS "trust_event_correction_of_trust_event_id_fkey";

-- DropForeignKey
ALTER TABLE "audit"."trust_event" DROP CONSTRAINT IF EXISTS "trust_event_prior_trust_event_id_fkey";

-- DropForeignKey
ALTER TABLE "audit"."trust_event" DROP CONSTRAINT IF EXISTS "trust_event_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "comms"."acknowledgement" DROP CONSTRAINT IF EXISTS "acknowledgement_communication_event_id_fkey";

-- DropForeignKey
ALTER TABLE "comms"."acknowledgement" DROP CONSTRAINT IF EXISTS "acknowledgement_recipient_snapshot_id_fkey";

-- DropForeignKey
ALTER TABLE "comms"."acknowledgement" DROP CONSTRAINT IF EXISTS "acknowledgement_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "comms"."communication_event" DROP CONSTRAINT IF EXISTS "communication_event_created_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "comms"."communication_event" DROP CONSTRAINT IF EXISTS "communication_event_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "comms"."delivery_attempt" DROP CONSTRAINT IF EXISTS "delivery_attempt_recipient_snapshot_id_fkey";

-- DropForeignKey
ALTER TABLE "comms"."delivery_attempt" DROP CONSTRAINT IF EXISTS "delivery_attempt_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "comms"."notification_preference" DROP CONSTRAINT IF EXISTS "fk_notification_preference_user_id";

-- DropForeignKey
ALTER TABLE "comms"."notification_preference" DROP CONSTRAINT IF EXISTS "notification_preference_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "comms"."notification_preference" DROP CONSTRAINT IF EXISTS "notification_preference_user_id_fkey";

-- DropForeignKey
ALTER TABLE "comms"."recipient_snapshot" DROP CONSTRAINT IF EXISTS "fk_recipient_snapshot_user_id";

-- DropForeignKey
ALTER TABLE "comms"."recipient_snapshot" DROP CONSTRAINT IF EXISTS "recipient_snapshot_communication_event_id_fkey";

-- DropForeignKey
ALTER TABLE "comms"."recipient_snapshot" DROP CONSTRAINT IF EXISTS "recipient_snapshot_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."attendance" DROP CONSTRAINT IF EXISTS "attendance_edir_meeting_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."attendance" DROP CONSTRAINT IF EXISTS "attendance_edir_membership_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."attendance" DROP CONSTRAINT IF EXISTS "attendance_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_approval" DROP CONSTRAINT IF EXISTS "benefit_approval_approver_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_approval" DROP CONSTRAINT IF EXISTS "benefit_approval_benefit_case_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_approval" DROP CONSTRAINT IF EXISTS "benefit_approval_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_case" DROP CONSTRAINT IF EXISTS "benefit_case_death_event_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_case" DROP CONSTRAINT IF EXISTS "benefit_case_edir_membership_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_case" DROP CONSTRAINT IF EXISTS "benefit_case_edir_rule_version_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_case" DROP CONSTRAINT IF EXISTS "benefit_case_edir_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_case" DROP CONSTRAINT IF EXISTS "benefit_case_eligible_relationship_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_case" DROP CONSTRAINT IF EXISTS "benefit_case_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_fulfillment" DROP CONSTRAINT IF EXISTS "benefit_fulfillment_benefit_approval_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_fulfillment" DROP CONSTRAINT IF EXISTS "benefit_fulfillment_benefit_case_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_fulfillment" DROP CONSTRAINT IF EXISTS "benefit_fulfillment_evidence_file_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_fulfillment" DROP CONSTRAINT IF EXISTS "benefit_fulfillment_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_rule" DROP CONSTRAINT IF EXISTS "benefit_rule_edir_rule_version_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_rule" DROP CONSTRAINT IF EXISTS "benefit_rule_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."bylaw_history" DROP CONSTRAINT IF EXISTS "bylaw_history_actor_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."bylaw_history" DROP CONSTRAINT IF EXISTS "bylaw_history_tenant_id_edir_workspace_id_bylaw_version_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."bylaw_version" DROP CONSTRAINT IF EXISTS "bylaw_version_adopted_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."bylaw_version" DROP CONSTRAINT IF EXISTS "bylaw_version_created_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."bylaw_version" DROP CONSTRAINT IF EXISTS "bylaw_version_tenant_id_edir_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."committee" DROP CONSTRAINT IF EXISTS "committee_edir_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."committee" DROP CONSTRAINT IF EXISTS "committee_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."contribution_obligation" DROP CONSTRAINT IF EXISTS "contribution_obligation_edir_membership_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."contribution_obligation" DROP CONSTRAINT IF EXISTS "contribution_obligation_edir_rule_version_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."contribution_obligation" DROP CONSTRAINT IF EXISTS "contribution_obligation_obligation_identity_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."contribution_obligation" DROP CONSTRAINT IF EXISTS "contribution_obligation_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."contribution_obligation" DROP CONSTRAINT IF EXISTS "fk_edir_obligation_contribution_schedule";

-- DropForeignKey
ALTER TABLE "edir"."contribution_obligation" DROP CONSTRAINT IF EXISTS "fk_edir_obligation_workspace";

-- DropForeignKey
ALTER TABLE "edir"."contribution_payment_request" DROP CONSTRAINT IF EXISTS "contribution_payment_request_reviewed_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."contribution_payment_request" DROP CONSTRAINT IF EXISTS "fk_edir_payment_request_evidence_file";

-- DropForeignKey
ALTER TABLE "edir"."contribution_payment_request" DROP CONSTRAINT IF EXISTS "fk_edir_payment_request_membership";

-- DropForeignKey
ALTER TABLE "edir"."contribution_payment_request" DROP CONSTRAINT IF EXISTS "fk_edir_payment_request_obligation";

-- DropForeignKey
ALTER TABLE "edir"."contribution_payment_request" DROP CONSTRAINT IF EXISTS "fk_edir_payment_request_workspace";

-- DropForeignKey
ALTER TABLE "edir"."contribution_reminder" DROP CONSTRAINT IF EXISTS "contribution_reminder_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."contribution_reminder" DROP CONSTRAINT IF EXISTS "fk_edir_contribution_reminder_schedule";

-- DropForeignKey
ALTER TABLE "edir"."contribution_schedule" DROP CONSTRAINT IF EXISTS "contribution_schedule_created_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."contribution_schedule" DROP CONSTRAINT IF EXISTS "fk_edir_contribution_schedule_workspace";

-- DropForeignKey
ALTER TABLE "edir"."custom_setting" DROP CONSTRAINT IF EXISTS "fk_edir_custom_setting_workspace";

-- DropForeignKey
ALTER TABLE "edir"."custom_setting_version" DROP CONSTRAINT IF EXISTS "fk_edir_custom_setting_version_setting";

-- DropForeignKey
ALTER TABLE "edir"."death_event" DROP CONSTRAINT IF EXISTS "death_event_edir_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."death_event" DROP CONSTRAINT IF EXISTS "death_event_reported_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."death_event" DROP CONSTRAINT IF EXISTS "death_event_subject_membership_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."death_event" DROP CONSTRAINT IF EXISTS "death_event_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."death_event" DROP CONSTRAINT IF EXISTS "death_event_verified_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."death_event" DROP CONSTRAINT IF EXISTS "fk_death_event_subject_user_id";

-- DropForeignKey
ALTER TABLE "edir"."event_assistance_assignment" DROP CONSTRAINT IF EXISTS "event_assistance_assignment_assigned_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."event_assistance_assignment" DROP CONSTRAINT IF EXISTS "event_assistance_assignment_death_event_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."event_assistance_assignment" DROP CONSTRAINT IF EXISTS "event_assistance_assignment_edir_membership_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."event_assistance_assignment" DROP CONSTRAINT IF EXISTS "event_assistance_assignment_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."event_assistance_assignment" DROP CONSTRAINT IF EXISTS "fk_edir_event_assistance_workspace";

-- DropForeignKey
ALTER TABLE "edir"."exemption" DROP CONSTRAINT IF EXISTS "exemption_approved_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."exemption" DROP CONSTRAINT IF EXISTS "exemption_edir_membership_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."exemption" DROP CONSTRAINT IF EXISTS "exemption_edir_obligation_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."exemption" DROP CONSTRAINT IF EXISTS "exemption_edir_penalty_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."exemption" DROP CONSTRAINT IF EXISTS "exemption_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."family_relationship_request" DROP CONSTRAINT IF EXISTS "family_relationship_request_edir_membership_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."family_relationship_request" DROP CONSTRAINT IF EXISTS "family_relationship_request_edir_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."family_relationship_request" DROP CONSTRAINT IF EXISTS "family_relationship_request_reviewed_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."family_relationship_request" DROP CONSTRAINT IF EXISTS "family_relationship_request_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."family_relationship_request" DROP CONSTRAINT IF EXISTS "fk_family_relationship_request_requester_user_id";

-- DropForeignKey
ALTER TABLE "edir"."financial_entry" DROP CONSTRAINT IF EXISTS "financial_entry_evidence_file_fkey";

-- DropForeignKey
ALTER TABLE "edir"."financial_entry" DROP CONSTRAINT IF EXISTS "financial_entry_workspace_fkey";

-- DropForeignKey
ALTER TABLE "edir"."governance_decision" DROP CONSTRAINT IF EXISTS "governance_decision_edir_meeting_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."governance_decision" DROP CONSTRAINT IF EXISTS "governance_decision_edir_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."governance_decision" DROP CONSTRAINT IF EXISTS "governance_decision_recorded_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."governance_decision" DROP CONSTRAINT IF EXISTS "governance_decision_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."historical_register_entry" DROP CONSTRAINT IF EXISTS "fk_edir_historical_imported_fact";

-- DropForeignKey
ALTER TABLE "edir"."historical_register_entry" DROP CONSTRAINT IF EXISTS "historical_register_entry_edir_membership_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."historical_register_entry" DROP CONSTRAINT IF EXISTS "historical_register_entry_edir_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."historical_register_entry" DROP CONSTRAINT IF EXISTS "historical_register_entry_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."meeting" DROP CONSTRAINT IF EXISTS "meeting_edir_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."meeting" DROP CONSTRAINT IF EXISTS "meeting_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."membership" DROP CONSTRAINT IF EXISTS "fk_membership_user_id";

-- DropForeignKey
ALTER TABLE "edir"."membership" DROP CONSTRAINT IF EXISTS "membership_edir_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."membership" DROP CONSTRAINT IF EXISTS "membership_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."membership_history" DROP CONSTRAINT IF EXISTS "membership_history_changed_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."membership_history" DROP CONSTRAINT IF EXISTS "membership_history_edir_membership_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."membership_history" DROP CONSTRAINT IF EXISTS "membership_history_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."office_holder_assignment" DROP CONSTRAINT IF EXISTS "fk_office_holder_assignment_user_id";

-- DropForeignKey
ALTER TABLE "edir"."office_holder_assignment" DROP CONSTRAINT IF EXISTS "office_holder_assignment_appointed_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."office_holder_assignment" DROP CONSTRAINT IF EXISTS "office_holder_assignment_committee_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."office_holder_assignment" DROP CONSTRAINT IF EXISTS "office_holder_assignment_edir_membership_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."office_holder_assignment" DROP CONSTRAINT IF EXISTS "office_holder_assignment_edir_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."office_holder_assignment" DROP CONSTRAINT IF EXISTS "office_holder_assignment_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."penalty" DROP CONSTRAINT IF EXISTS "penalty_edir_membership_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."penalty" DROP CONSTRAINT IF EXISTS "penalty_edir_obligation_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."penalty" DROP CONSTRAINT IF EXISTS "penalty_edir_rule_version_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."penalty" DROP CONSTRAINT IF EXISTS "penalty_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."relationship" DROP CONSTRAINT IF EXISTS "fk_relationship_related_user_id";

-- DropForeignKey
ALTER TABLE "edir"."relationship" DROP CONSTRAINT IF EXISTS "relationship_edir_membership_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."relationship" DROP CONSTRAINT IF EXISTS "relationship_edir_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."relationship" DROP CONSTRAINT IF EXISTS "relationship_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."relationship" DROP CONSTRAINT IF EXISTS "relationship_verified_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."relationship_history" DROP CONSTRAINT IF EXISTS "relationship_history_actor_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."relationship_history" DROP CONSTRAINT IF EXISTS "relationship_history_tenant_id_edir_workspace_id_edir_rela_fkey";

-- DropForeignKey
ALTER TABLE "edir"."rule_version" DROP CONSTRAINT IF EXISTS "rule_version_created_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."rule_version" DROP CONSTRAINT IF EXISTS "rule_version_edir_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."rule_version" DROP CONSTRAINT IF EXISTS "rule_version_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."tirumba_event" DROP CONSTRAINT IF EXISTS "tirumba_event_created_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."tirumba_event" DROP CONSTRAINT IF EXISTS "tirumba_event_death_event_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."tirumba_event" DROP CONSTRAINT IF EXISTS "tirumba_event_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."workspace" DROP CONSTRAINT IF EXISTS "workspace_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."contribution_schedule_item" DROP CONSTRAINT IF EXISTS "contribution_schedule_item_cycle_participation_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."contribution_schedule_item" DROP CONSTRAINT IF EXISTS "contribution_schedule_item_equb_cycle_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."contribution_schedule_item" DROP CONSTRAINT IF EXISTS "contribution_schedule_item_obligation_identity_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."contribution_schedule_item" DROP CONSTRAINT IF EXISTS "contribution_schedule_item_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle" DROP CONSTRAINT IF EXISTS "cycle_equb_template_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle" DROP CONSTRAINT IF EXISTS "cycle_equb_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle" DROP CONSTRAINT IF EXISTS "cycle_predecessor_cycle_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle" DROP CONSTRAINT IF EXISTS "cycle_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle" DROP CONSTRAINT IF EXISTS "fk_equb_cycle_template_scope";

-- DropForeignKey
ALTER TABLE "equb"."cycle" DROP CONSTRAINT IF EXISTS "fk_equb_cycle_workspace_scope";

-- DropForeignKey
ALTER TABLE "equb"."cycle_expense" DROP CONSTRAINT IF EXISTS "cycle_expense_recorded_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle_expense" DROP CONSTRAINT IF EXISTS "cycle_expense_reviewed_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle_expense" DROP CONSTRAINT IF EXISTS "cycle_expense_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle_expense" DROP CONSTRAINT IF EXISTS "fk_equb_cycle_expense_cycle_scope";

-- DropForeignKey
ALTER TABLE "equb"."cycle_income" DROP CONSTRAINT IF EXISTS "cycle_income_recorded_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle_income" DROP CONSTRAINT IF EXISTS "cycle_income_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle_income" DROP CONSTRAINT IF EXISTS "fk_equb_cycle_income_cycle_scope";

-- DropForeignKey
ALTER TABLE "equb"."cycle_participation" DROP CONSTRAINT IF EXISTS "cycle_participation_equb_cycle_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle_participation" DROP CONSTRAINT IF EXISTS "cycle_participation_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle_participation" DROP CONSTRAINT IF EXISTS "fk_cycle_participation_user_id";

-- DropForeignKey
ALTER TABLE "equb"."cycle_participation" DROP CONSTRAINT IF EXISTS "fk_equb_participation_cycle_scope";

-- DropForeignKey
ALTER TABLE "equb"."cycle_reconciliation" DROP CONSTRAINT IF EXISTS "cycle_reconciliation_closed_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle_reconciliation" DROP CONSTRAINT IF EXISTS "cycle_reconciliation_equb_cycle_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle_reconciliation" DROP CONSTRAINT IF EXISTS "cycle_reconciliation_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle_request" DROP CONSTRAINT IF EXISTS "cycle_request_requested_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle_request" DROP CONSTRAINT IF EXISTS "cycle_request_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle_request" DROP CONSTRAINT IF EXISTS "fk_equb_cycle_request_workspace";

-- DropForeignKey
ALTER TABLE "equb"."cycle_rule_snapshot" DROP CONSTRAINT IF EXISTS "cycle_rule_snapshot_equb_cycle_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle_rule_snapshot" DROP CONSTRAINT IF EXISTS "cycle_rule_snapshot_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle_rule_snapshot" DROP CONSTRAINT IF EXISTS "fk_equb_snapshot_cycle_scope";

-- DropForeignKey
ALTER TABLE "equb"."draw_participant" DROP CONSTRAINT IF EXISTS "fk_equb_draw_participant_participation";

-- DropForeignKey
ALTER TABLE "equb"."draw_participant" DROP CONSTRAINT IF EXISTS "fk_equb_draw_participant_result";

-- DropForeignKey
ALTER TABLE "equb"."draw_participant" DROP CONSTRAINT IF EXISTS "fk_equb_draw_participant_tenant";

-- DropForeignKey
ALTER TABLE "equb"."participation_history" DROP CONSTRAINT IF EXISTS "participation_history_changed_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."participation_history" DROP CONSTRAINT IF EXISTS "participation_history_cycle_participation_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."participation_history" DROP CONSTRAINT IF EXISTS "participation_history_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."payout" DROP CONSTRAINT IF EXISTS "fk_payout_cycle_scope";

-- DropForeignKey
ALTER TABLE "equb"."payout" DROP CONSTRAINT IF EXISTS "fk_payout_winner_user";

-- DropForeignKey
ALTER TABLE "equb"."payout" DROP CONSTRAINT IF EXISTS "payout_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."payout_authorization" DROP CONSTRAINT IF EXISTS "fk_authorization_payout";

-- DropForeignKey
ALTER TABLE "equb"."payout_authorization" DROP CONSTRAINT IF EXISTS "payout_authorization_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."payout_fulfillment" DROP CONSTRAINT IF EXISTS "fk_fulfillment_payout";

-- DropForeignKey
ALTER TABLE "equb"."payout_fulfillment" DROP CONSTRAINT IF EXISTS "payout_fulfillment_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."payout_signature" DROP CONSTRAINT IF EXISTS "fk_equb_payout_signature_payout";

-- DropForeignKey
ALTER TABLE "equb"."payout_signature" DROP CONSTRAINT IF EXISTS "fk_equb_payout_signature_tenant";

-- DropForeignKey
ALTER TABLE "equb"."payout_signature" DROP CONSTRAINT IF EXISTS "fk_equb_payout_signature_user";

-- DropForeignKey
ALTER TABLE "equb"."payout_signature" DROP CONSTRAINT IF EXISTS "fk_payout_signature_signatory_user_id";

-- DropForeignKey
ALTER TABLE "equb"."position_share_holder" DROP CONSTRAINT IF EXISTS "fk_equb_co_participation_cycle";

-- DropForeignKey
ALTER TABLE "equb"."position_share_holder" DROP CONSTRAINT IF EXISTS "fk_equb_co_participation_primary";

-- DropForeignKey
ALTER TABLE "equb"."position_share_holder" DROP CONSTRAINT IF EXISTS "fk_equb_co_participation_tenant";

-- DropForeignKey
ALTER TABLE "equb"."position_share_holder" DROP CONSTRAINT IF EXISTS "fk_position_share_holder_user_id";

-- DropForeignKey
ALTER TABLE "equb"."round_buy_request" DROP CONSTRAINT IF EXISTS "fk_round_buy_request_cycle";

-- DropForeignKey
ALTER TABLE "equb"."round_buy_request" DROP CONSTRAINT IF EXISTS "round_buy_request_requester_user_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."round_buy_request" DROP CONSTRAINT IF EXISTS "round_buy_request_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."saving_payment_request" DROP CONSTRAINT IF EXISTS "fk_equb_saving_request_cycle";

-- DropForeignKey
ALTER TABLE "equb"."saving_payment_request" DROP CONSTRAINT IF EXISTS "fk_equb_saving_request_evidence_file";

-- DropForeignKey
ALTER TABLE "equb"."saving_payment_request" DROP CONSTRAINT IF EXISTS "fk_equb_saving_request_participation";

-- DropForeignKey
ALTER TABLE "equb"."saving_payment_request" DROP CONSTRAINT IF EXISTS "fk_equb_saving_request_payment";

-- DropForeignKey
ALTER TABLE "equb"."saving_payment_request" DROP CONSTRAINT IF EXISTS "fk_equb_saving_request_reviewer";

-- DropForeignKey
ALTER TABLE "equb"."saving_payment_request" DROP CONSTRAINT IF EXISTS "fk_equb_saving_request_tenant";

-- DropForeignKey
ALTER TABLE "equb"."saving_payment_request" DROP CONSTRAINT IF EXISTS "fk_saving_payment_request_submitted_by_user_id";

-- DropForeignKey
ALTER TABLE "equb"."saving_penalty" DROP CONSTRAINT IF EXISTS "fk_equb_saving_penalty_creator";

-- DropForeignKey
ALTER TABLE "equb"."saving_penalty" DROP CONSTRAINT IF EXISTS "fk_equb_saving_penalty_cycle";

-- DropForeignKey
ALTER TABLE "equb"."saving_penalty" DROP CONSTRAINT IF EXISTS "fk_equb_saving_penalty_identity";

-- DropForeignKey
ALTER TABLE "equb"."saving_penalty" DROP CONSTRAINT IF EXISTS "fk_equb_saving_penalty_participation";

-- DropForeignKey
ALTER TABLE "equb"."saving_penalty" DROP CONSTRAINT IF EXISTS "fk_equb_saving_penalty_round";

-- DropForeignKey
ALTER TABLE "equb"."saving_penalty" DROP CONSTRAINT IF EXISTS "fk_equb_saving_penalty_tenant";

-- DropForeignKey
ALTER TABLE "equb"."saving_penalty" DROP CONSTRAINT IF EXISTS "fk_equb_saving_penalty_waiver";

-- DropForeignKey
ALTER TABLE "equb"."selection_result" DROP CONSTRAINT IF EXISTS "selection_result_approved_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."selection_result" DROP CONSTRAINT IF EXISTS "selection_result_correction_of_selection_result_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."selection_result" DROP CONSTRAINT IF EXISTS "selection_result_equb_cycle_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."selection_result" DROP CONSTRAINT IF EXISTS "selection_result_recorded_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."selection_result" DROP CONSTRAINT IF EXISTS "selection_result_selected_participation_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."selection_result" DROP CONSTRAINT IF EXISTS "selection_result_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."template" DROP CONSTRAINT IF EXISTS "fk_equb_template_workspace_scope";

-- DropForeignKey
ALTER TABLE "equb"."template" DROP CONSTRAINT IF EXISTS "template_equb_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."template" DROP CONSTRAINT IF EXISTS "template_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."turn_assignment" DROP CONSTRAINT IF EXISTS "turn_assignment_cycle_participation_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."turn_assignment" DROP CONSTRAINT IF EXISTS "turn_assignment_equb_cycle_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."turn_assignment" DROP CONSTRAINT IF EXISTS "turn_assignment_selection_result_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."turn_assignment" DROP CONSTRAINT IF EXISTS "turn_assignment_supersedes_turn_assignment_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."turn_assignment" DROP CONSTRAINT IF EXISTS "turn_assignment_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."turn_transfer" DROP CONSTRAINT IF EXISTS "fk_turn_transfer_buyer_user_id";

-- DropForeignKey
ALTER TABLE "equb"."turn_transfer" DROP CONSTRAINT IF EXISTS "fk_turn_transfer_seller_user_id";

-- DropForeignKey
ALTER TABLE "equb"."turn_transfer" DROP CONSTRAINT IF EXISTS "turn_transfer_buyer_participation_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."turn_transfer" DROP CONSTRAINT IF EXISTS "turn_transfer_equb_cycle_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."turn_transfer" DROP CONSTRAINT IF EXISTS "turn_transfer_new_turn_assignment_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."turn_transfer" DROP CONSTRAINT IF EXISTS "turn_transfer_original_turn_assignment_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."turn_transfer" DROP CONSTRAINT IF EXISTS "turn_transfer_payment_evidence_file_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."turn_transfer" DROP CONSTRAINT IF EXISTS "turn_transfer_payout_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."turn_transfer" DROP CONSTRAINT IF EXISTS "turn_transfer_requested_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."turn_transfer" DROP CONSTRAINT IF EXISTS "turn_transfer_reviewed_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."turn_transfer" DROP CONSTRAINT IF EXISTS "turn_transfer_seller_participation_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."turn_transfer" DROP CONSTRAINT IF EXISTS "turn_transfer_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."workspace" DROP CONSTRAINT IF EXISTS "workspace_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."collection_reconciliation" DROP CONSTRAINT IF EXISTS "collection_reconciliation_collection_reference_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."collection_reconciliation" DROP CONSTRAINT IF EXISTS "collection_reconciliation_resolved_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."collection_reconciliation" DROP CONSTRAINT IF EXISTS "collection_reconciliation_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."collection_reference" DROP CONSTRAINT IF EXISTS "collection_reference_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."collection_reference" DROP CONSTRAINT IF EXISTS "fk_collection_edir_meeting";

-- Some databases already have the Prisma-generated constraint name.
ALTER TABLE "finance"."collection_reference" DROP CONSTRAINT IF EXISTS "collection_reference_edir_meeting_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."financial_adjustment" DROP CONSTRAINT IF EXISTS "financial_adjustment_actor_user_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."financial_adjustment" DROP CONSTRAINT IF EXISTS "financial_adjustment_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."obligation_identity" DROP CONSTRAINT IF EXISTS "obligation_identity_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."payment" DROP CONSTRAINT IF EXISTS "fk_payment_payer_user_id";

-- DropForeignKey
ALTER TABLE "finance"."payment" DROP CONSTRAINT IF EXISTS "payment_recorded_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."payment" DROP CONSTRAINT IF EXISTS "payment_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."payment_allocation" DROP CONSTRAINT IF EXISTS "payment_allocation_obligation_identity_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."payment_allocation" DROP CONSTRAINT IF EXISTS "payment_allocation_payment_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."payment_allocation" DROP CONSTRAINT IF EXISTS "payment_allocation_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."payment_evidence" DROP CONSTRAINT IF EXISTS "fk_payment_evidence_file";

-- DropForeignKey
ALTER TABLE "finance"."payment_evidence" DROP CONSTRAINT IF EXISTS "payment_evidence_captured_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."payment_evidence" DROP CONSTRAINT IF EXISTS "payment_evidence_payment_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."payment_evidence" DROP CONSTRAINT IF EXISTS "payment_evidence_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."receipt" DROP CONSTRAINT IF EXISTS "receipt_payment_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."receipt" DROP CONSTRAINT IF EXISTS "receipt_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."bylaw_article" DROP CONSTRAINT IF EXISTS "bylaw_article_bylaw_version_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."bylaw_article" DROP CONSTRAINT IF EXISTS "bylaw_article_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."bylaw_document" DROP CONSTRAINT IF EXISTS "bylaw_document_created_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."bylaw_document" DROP CONSTRAINT IF EXISTS "bylaw_document_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."bylaw_document" DROP CONSTRAINT IF EXISTS "fk_bylaw_document_active_version";

-- DropForeignKey
ALTER TABLE "platform"."bylaw_version" DROP CONSTRAINT IF EXISTS "bylaw_version_bylaw_document_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."bylaw_version" DROP CONSTRAINT IF EXISTS "bylaw_version_created_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."bylaw_version" DROP CONSTRAINT IF EXISTS "bylaw_version_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."device" DROP CONSTRAINT IF EXISTS "device_registered_user_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."device" DROP CONSTRAINT IF EXISTS "device_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."role" DROP CONSTRAINT IF EXISTS "role_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."role_assignment" DROP CONSTRAINT IF EXISTS "role_assignment_assigned_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."role_assignment" DROP CONSTRAINT IF EXISTS "role_assignment_role_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."role_assignment" DROP CONSTRAINT IF EXISTS "role_assignment_tenant_access_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."role_assignment" DROP CONSTRAINT IF EXISTS "role_assignment_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."role_assignment" DROP CONSTRAINT IF EXISTS "role_assignment_user_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."role_permission" DROP CONSTRAINT IF EXISTS "role_permission_permission_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."role_permission" DROP CONSTRAINT IF EXISTS "role_permission_role_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."support_access_grant" DROP CONSTRAINT IF EXISTS "support_access_grant_operator_user_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."support_access_grant" DROP CONSTRAINT IF EXISTS "support_access_grant_revoked_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."support_access_grant" DROP CONSTRAINT IF EXISTS "support_access_grant_support_case_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."support_access_grant" DROP CONSTRAINT IF EXISTS "support_access_grant_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."support_case" DROP CONSTRAINT IF EXISTS "support_case_approved_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."support_case" DROP CONSTRAINT IF EXISTS "support_case_requested_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."support_case" DROP CONSTRAINT IF EXISTS "support_case_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."tenant_access" DROP CONSTRAINT IF EXISTS "tenant_access_granted_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."tenant_access" DROP CONSTRAINT IF EXISTS "tenant_access_revoked_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."tenant_access" DROP CONSTRAINT IF EXISTS "tenant_access_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."tenant_access" DROP CONSTRAINT IF EXISTS "tenant_access_user_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."tenant_settings" DROP CONSTRAINT IF EXISTS "tenant_settings_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."duplicate_candidate" DROP CONSTRAINT IF EXISTS "duplicate_candidate_import_batch_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."duplicate_candidate" DROP CONSTRAINT IF EXISTS "duplicate_candidate_imported_fact_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."duplicate_candidate" DROP CONSTRAINT IF EXISTS "duplicate_candidate_reviewer_user_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."duplicate_candidate" DROP CONSTRAINT IF EXISTS "duplicate_candidate_source_record_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."duplicate_candidate" DROP CONSTRAINT IF EXISTS "duplicate_candidate_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."file_association" DROP CONSTRAINT IF EXISTS "file_association_file_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."file_association" DROP CONSTRAINT IF EXISTS "file_association_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."file_object" DROP CONSTRAINT IF EXISTS "file_object_created_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."file_object" DROP CONSTRAINT IF EXISTS "file_object_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."import_batch" DROP CONSTRAINT IF EXISTS "import_batch_operator_user_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."import_batch" DROP CONSTRAINT IF EXISTS "import_batch_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."import_correction" DROP CONSTRAINT IF EXISTS "import_correction_actor_user_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."import_correction" DROP CONSTRAINT IF EXISTS "import_correction_imported_fact_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."import_correction" DROP CONSTRAINT IF EXISTS "import_correction_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."imported_fact" DROP CONSTRAINT IF EXISTS "imported_fact_entered_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."imported_fact" DROP CONSTRAINT IF EXISTS "imported_fact_import_batch_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."imported_fact" DROP CONSTRAINT IF EXISTS "imported_fact_source_record_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."imported_fact" DROP CONSTRAINT IF EXISTS "imported_fact_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."source_record" DROP CONSTRAINT IF EXISTS "source_record_file_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."source_record" DROP CONSTRAINT IF EXISTS "source_record_import_batch_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."source_record" DROP CONSTRAINT IF EXISTS "source_record_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."verification_record" DROP CONSTRAINT IF EXISTS "verification_record_evidence_file_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."verification_record" DROP CONSTRAINT IF EXISTS "verification_record_imported_fact_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."verification_record" DROP CONSTRAINT IF EXISTS "verification_record_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."verification_record" DROP CONSTRAINT IF EXISTS "verification_record_verifier_user_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."conflict_resolution" DROP CONSTRAINT IF EXISTS "conflict_resolution_actor_user_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."conflict_resolution" DROP CONSTRAINT IF EXISTS "conflict_resolution_resulting_operation_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."conflict_resolution" DROP CONSTRAINT IF EXISTS "conflict_resolution_sync_conflict_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."conflict_resolution" DROP CONSTRAINT IF EXISTS "conflict_resolution_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."device_data_scope" DROP CONSTRAINT IF EXISTS "device_data_scope_device_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."device_data_scope" DROP CONSTRAINT IF EXISTS "device_data_scope_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."idempotency_record" DROP CONSTRAINT IF EXISTS "idempotency_record_device_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."idempotency_record" DROP CONSTRAINT IF EXISTS "idempotency_record_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."sync_conflict" DROP CONSTRAINT IF EXISTS "sync_conflict_sync_operation_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."sync_conflict" DROP CONSTRAINT IF EXISTS "sync_conflict_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."sync_cursor" DROP CONSTRAINT IF EXISTS "sync_cursor_device_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."sync_cursor" DROP CONSTRAINT IF EXISTS "sync_cursor_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."sync_operation" DROP CONSTRAINT IF EXISTS "sync_operation_device_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."sync_operation" DROP CONSTRAINT IF EXISTS "sync_operation_tenant_id_fkey";

-- Drop the unique constraint (and its backing index) if present.
ALTER TABLE "equb"."payout_authorization" DROP CONSTRAINT IF EXISTS "uq_payout_authorization_payout";

ALTER TABLE "equb"."payout_fulfillment" DROP CONSTRAINT IF EXISTS "uq_payout_fulfillment_payout";

-- AlterTable
ALTER TABLE "auth"."account" ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();

-- AlterTable
ALTER TABLE "auth"."session" ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();

-- AlterTable
ALTER TABLE "auth"."user" ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();

-- AlterTable
ALTER TABLE "auth"."verification" ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();

-- AlterTable
ALTER TABLE "edir"."family_relationship_request" ALTER COLUMN "requester_user_id" SET NOT NULL;

-- AlterTable
ALTER TABLE "edir"."relationship" ALTER COLUMN "related_user_id" SET NOT NULL;

-- AlterTable
ALTER TABLE "equb"."cycle_expense" ALTER COLUMN "approval_status" SET NOT NULL;

-- AlterTable
ALTER TABLE "equb"."draw_participant" RENAME CONSTRAINT "pk_equb_draw_participant" TO "draw_participant_pkey";

-- AlterTable
ALTER TABLE "equb"."payout_authorization" DROP CONSTRAINT IF EXISTS "payout_authorization_pkey",
DROP COLUMN "authorization_id",
DROP COLUMN "authorized",
DROP COLUMN "authorized_by",
DROP COLUMN "created_at",
DROP COLUMN "notes",
DROP COLUMN "payout_id",
ADD COLUMN     "approver_user_id" UUID NOT NULL,
ADD COLUMN     "authorized_amount" DECIMAL(19,4) NOT NULL,
ADD COLUMN     "currency" CHAR(3) NOT NULL DEFAULT 'ETB',
ADD COLUMN     "cycle_participation_id" UUID NOT NULL,
ADD COLUMN     "equb_cycle_id" UUID NOT NULL,
ADD COLUMN     "equb_turn_assignment_id" UUID NOT NULL,
ADD COLUMN     "payout_authorization_id" UUID NOT NULL DEFAULT gen_random_uuid(),
ADD COLUMN     "status" TEXT NOT NULL,
ALTER COLUMN "authorized_at" SET DEFAULT CURRENT_TIMESTAMP,
ADD CONSTRAINT "payout_authorization_pkey" PRIMARY KEY ("payout_authorization_id");

-- AlterTable
ALTER TABLE "equb"."payout_fulfillment" DROP CONSTRAINT IF EXISTS "payout_fulfillment_pkey",
DROP COLUMN "amount",
DROP COLUMN "fulfilled",
DROP COLUMN "fulfilled_by",
DROP COLUMN "fulfillment_id",
DROP COLUMN "notes",
DROP COLUMN "payment_evidence",
DROP COLUMN "payment_method",
DROP COLUMN "payment_reference",
DROP COLUMN "payout_id",
ADD COLUMN     "currency" CHAR(3) NOT NULL DEFAULT 'ETB',
ADD COLUMN     "external_reference" TEXT,
ADD COLUMN     "fulfilled_amount" DECIMAL(19,4) NOT NULL,
ADD COLUMN     "fulfillment_method" TEXT,
ADD COLUMN     "payout_authorization_id" UUID NOT NULL,
ADD COLUMN     "payout_fulfillment_id" UUID NOT NULL DEFAULT gen_random_uuid(),
ADD COLUMN     "status" TEXT NOT NULL,
ALTER COLUMN "fulfilled_at" DROP NOT NULL,
ADD CONSTRAINT "payout_fulfillment_pkey" PRIMARY KEY ("payout_fulfillment_id");

-- AlterTable
ALTER TABLE "equb"."payout_signature" RENAME CONSTRAINT "pk_equb_payout_signature" TO "payout_signature_pkey";

-- AlterTable
ALTER TABLE "equb"."position_share_holder" RENAME CONSTRAINT "pk_equb_position_share_holder" TO "position_share_holder_pkey";

-- AlterTable
ALTER TABLE "equb"."saving_payment_request" ALTER COLUMN "submitted_by_user_id" SET NOT NULL;
ALTER TABLE "equb"."saving_payment_request" RENAME CONSTRAINT "pk_equb_saving_payment_request" TO "saving_payment_request_pkey";

-- AlterTable
ALTER TABLE "equb"."saving_penalty" RENAME CONSTRAINT "pk_equb_saving_penalty" TO "saving_penalty_pkey";

-- DropTable
DROP TABLE "equb"."payout";

-- DropTable
DROP TABLE "equb"."round_buy_request";

-- DropTable
DROP TABLE "equb"."turn_transfer";

-- CreateIndex
CREATE INDEX "ix_edir_membership_person" ON "edir"."membership"("tenant_id", "user_id");

-- CreateIndex
CREATE INDEX "ix_edir_relationship_event_lookup" ON "edir"."relationship"("edir_membership_id", "related_user_id", "effective_from", "effective_to");

-- CreateIndex
CREATE INDEX "ix_equb_participation_person" ON "equb"."cycle_participation"("equb_cycle_id", "user_id");

-- AddForeignKey
ALTER TABLE "platform"."tenant_settings" ADD CONSTRAINT "tenant_settings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."tenant_access" ADD CONSTRAINT "tenant_access_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."tenant_access" ADD CONSTRAINT "tenant_access_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."tenant_access" ADD CONSTRAINT "tenant_access_granted_by_user_id_fkey" FOREIGN KEY ("granted_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."tenant_access" ADD CONSTRAINT "tenant_access_revoked_by_user_id_fkey" FOREIGN KEY ("revoked_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."role" ADD CONSTRAINT "role_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."role_permission" ADD CONSTRAINT "role_permission_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "platform"."role"("role_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."role_permission" ADD CONSTRAINT "role_permission_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "platform"."permission"("permission_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."role_assignment" ADD CONSTRAINT "role_assignment_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."role_assignment" ADD CONSTRAINT "role_assignment_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "platform"."role"("role_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."role_assignment" ADD CONSTRAINT "role_assignment_tenant_access_id_fkey" FOREIGN KEY ("tenant_access_id") REFERENCES "platform"."tenant_access"("tenant_access_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."role_assignment" ADD CONSTRAINT "role_assignment_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."role_assignment" ADD CONSTRAINT "role_assignment_assigned_by_user_id_fkey" FOREIGN KEY ("assigned_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."device" ADD CONSTRAINT "device_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."device" ADD CONSTRAINT "device_registered_user_id_fkey" FOREIGN KEY ("registered_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."support_case" ADD CONSTRAINT "support_case_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."support_case" ADD CONSTRAINT "support_case_requested_by_user_id_fkey" FOREIGN KEY ("requested_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."support_case" ADD CONSTRAINT "support_case_approved_by_user_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."support_access_grant" ADD CONSTRAINT "support_access_grant_support_case_id_fkey" FOREIGN KEY ("support_case_id") REFERENCES "platform"."support_case"("support_case_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."support_access_grant" ADD CONSTRAINT "support_access_grant_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."support_access_grant" ADD CONSTRAINT "support_access_grant_operator_user_id_fkey" FOREIGN KEY ("operator_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."support_access_grant" ADD CONSTRAINT "support_access_grant_revoked_by_user_id_fkey" FOREIGN KEY ("revoked_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance"."obligation_identity" ADD CONSTRAINT "obligation_identity_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance"."collection_reference" ADD CONSTRAINT "collection_reference_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance"."collection_reference" ADD CONSTRAINT "collection_reference_edir_meeting_id_fkey" FOREIGN KEY ("edir_meeting_id") REFERENCES "edir"."meeting"("edir_meeting_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."bylaw_document" ADD CONSTRAINT "bylaw_document_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."bylaw_document" ADD CONSTRAINT "bylaw_document_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."bylaw_document" ADD CONSTRAINT "bylaw_document_active_version_id_fkey" FOREIGN KEY ("active_version_id") REFERENCES "platform"."bylaw_version"("bylaw_version_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."bylaw_version" ADD CONSTRAINT "bylaw_version_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."bylaw_version" ADD CONSTRAINT "bylaw_version_bylaw_document_id_fkey" FOREIGN KEY ("bylaw_document_id") REFERENCES "platform"."bylaw_document"("bylaw_document_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."bylaw_version" ADD CONSTRAINT "bylaw_version_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."bylaw_article" ADD CONSTRAINT "bylaw_article_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."bylaw_article" ADD CONSTRAINT "bylaw_article_bylaw_version_id_fkey" FOREIGN KEY ("bylaw_version_id") REFERENCES "platform"."bylaw_version"("bylaw_version_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."workspace" ADD CONSTRAINT "workspace_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."financial_entry" ADD CONSTRAINT "financial_entry_tenant_id_edir_workspace_id_fkey" FOREIGN KEY ("tenant_id", "edir_workspace_id") REFERENCES "edir"."workspace"("tenant_id", "edir_workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."financial_entry" ADD CONSTRAINT "financial_entry_evidence_file_id_fkey" FOREIGN KEY ("evidence_file_id") REFERENCES "records"."file_object"("file_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."custom_setting" ADD CONSTRAINT "custom_setting_tenant_id_edir_workspace_id_fkey" FOREIGN KEY ("tenant_id", "edir_workspace_id") REFERENCES "edir"."workspace"("tenant_id", "edir_workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."custom_setting_version" ADD CONSTRAINT "custom_setting_version_tenant_id_edir_workspace_id_setting_fkey" FOREIGN KEY ("tenant_id", "edir_workspace_id", "setting_id") REFERENCES "edir"."custom_setting"("tenant_id", "edir_workspace_id", "setting_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."bylaw_version" ADD CONSTRAINT "bylaw_version_tenant_id_edir_workspace_id_fkey" FOREIGN KEY ("tenant_id", "edir_workspace_id") REFERENCES "edir"."workspace"("tenant_id", "edir_workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."bylaw_version" ADD CONSTRAINT "bylaw_version_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."bylaw_version" ADD CONSTRAINT "bylaw_version_adopted_by_user_id_fkey" FOREIGN KEY ("adopted_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."bylaw_history" ADD CONSTRAINT "bylaw_history_tenant_id_edir_workspace_id_bylaw_version_id_fkey" FOREIGN KEY ("tenant_id", "edir_workspace_id", "bylaw_version_id") REFERENCES "edir"."bylaw_version"("tenant_id", "edir_workspace_id", "bylaw_version_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."bylaw_history" ADD CONSTRAINT "bylaw_history_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."rule_version" ADD CONSTRAINT "rule_version_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."rule_version" ADD CONSTRAINT "rule_version_edir_workspace_id_fkey" FOREIGN KEY ("edir_workspace_id") REFERENCES "edir"."workspace"("edir_workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."rule_version" ADD CONSTRAINT "rule_version_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."membership" ADD CONSTRAINT "membership_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."membership" ADD CONSTRAINT "membership_edir_workspace_id_fkey" FOREIGN KEY ("edir_workspace_id") REFERENCES "edir"."workspace"("edir_workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."membership" ADD CONSTRAINT "membership_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."membership_history" ADD CONSTRAINT "membership_history_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."membership_history" ADD CONSTRAINT "membership_history_edir_membership_id_fkey" FOREIGN KEY ("edir_membership_id") REFERENCES "edir"."membership"("edir_membership_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."membership_history" ADD CONSTRAINT "membership_history_changed_by_user_id_fkey" FOREIGN KEY ("changed_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."relationship" ADD CONSTRAINT "relationship_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."relationship" ADD CONSTRAINT "relationship_edir_workspace_id_fkey" FOREIGN KEY ("edir_workspace_id") REFERENCES "edir"."workspace"("edir_workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."relationship" ADD CONSTRAINT "relationship_edir_membership_id_fkey" FOREIGN KEY ("edir_membership_id") REFERENCES "edir"."membership"("edir_membership_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."relationship" ADD CONSTRAINT "relationship_related_user_id_fkey" FOREIGN KEY ("related_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."relationship" ADD CONSTRAINT "relationship_verified_by_user_id_fkey" FOREIGN KEY ("verified_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."relationship_history" ADD CONSTRAINT "relationship_history_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."relationship_history" ADD CONSTRAINT "relationship_history_tenant_id_edir_workspace_id_edir_rela_fkey" FOREIGN KEY ("tenant_id", "edir_workspace_id", "edir_relationship_id") REFERENCES "edir"."relationship"("tenant_id", "edir_workspace_id", "edir_relationship_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."contribution_obligation" ADD CONSTRAINT "contribution_obligation_obligation_identity_id_fkey" FOREIGN KEY ("obligation_identity_id") REFERENCES "finance"."obligation_identity"("obligation_identity_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."contribution_obligation" ADD CONSTRAINT "contribution_obligation_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."contribution_obligation" ADD CONSTRAINT "contribution_obligation_tenant_id_edir_workspace_id_fkey" FOREIGN KEY ("tenant_id", "edir_workspace_id") REFERENCES "edir"."workspace"("tenant_id", "edir_workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."contribution_obligation" ADD CONSTRAINT "contribution_obligation_edir_membership_id_fkey" FOREIGN KEY ("edir_membership_id") REFERENCES "edir"."membership"("edir_membership_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."contribution_obligation" ADD CONSTRAINT "contribution_obligation_edir_rule_version_id_fkey" FOREIGN KEY ("edir_rule_version_id") REFERENCES "edir"."rule_version"("edir_rule_version_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."contribution_obligation" ADD CONSTRAINT "contribution_obligation_tenant_id_edir_workspace_id_edir_c_fkey" FOREIGN KEY ("tenant_id", "edir_workspace_id", "edir_contribution_schedule_id") REFERENCES "edir"."contribution_schedule"("tenant_id", "edir_workspace_id", "schedule_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."contribution_payment_request" ADD CONSTRAINT "contribution_payment_request_tenant_id_edir_workspace_id_fkey" FOREIGN KEY ("tenant_id", "edir_workspace_id") REFERENCES "edir"."workspace"("tenant_id", "edir_workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."contribution_payment_request" ADD CONSTRAINT "contribution_payment_request_edir_membership_id_fkey" FOREIGN KEY ("edir_membership_id") REFERENCES "edir"."membership"("edir_membership_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."contribution_payment_request" ADD CONSTRAINT "contribution_payment_request_edir_obligation_id_fkey" FOREIGN KEY ("edir_obligation_id") REFERENCES "edir"."contribution_obligation"("edir_obligation_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."contribution_payment_request" ADD CONSTRAINT "contribution_payment_request_reviewed_by_user_id_fkey" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."contribution_payment_request" ADD CONSTRAINT "contribution_payment_request_evidence_file_id_fkey" FOREIGN KEY ("evidence_file_id") REFERENCES "records"."file_object"("file_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."contribution_schedule" ADD CONSTRAINT "contribution_schedule_tenant_id_edir_workspace_id_fkey" FOREIGN KEY ("tenant_id", "edir_workspace_id") REFERENCES "edir"."workspace"("tenant_id", "edir_workspace_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."contribution_schedule" ADD CONSTRAINT "contribution_schedule_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."contribution_reminder" ADD CONSTRAINT "contribution_reminder_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."contribution_reminder" ADD CONSTRAINT "contribution_reminder_tenant_id_edir_workspace_id_schedule_fkey" FOREIGN KEY ("tenant_id", "edir_workspace_id", "schedule_id") REFERENCES "edir"."contribution_schedule"("tenant_id", "edir_workspace_id", "schedule_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."penalty" ADD CONSTRAINT "penalty_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."penalty" ADD CONSTRAINT "penalty_edir_membership_id_fkey" FOREIGN KEY ("edir_membership_id") REFERENCES "edir"."membership"("edir_membership_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."penalty" ADD CONSTRAINT "penalty_edir_obligation_id_fkey" FOREIGN KEY ("edir_obligation_id") REFERENCES "edir"."contribution_obligation"("edir_obligation_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."penalty" ADD CONSTRAINT "penalty_edir_rule_version_id_fkey" FOREIGN KEY ("edir_rule_version_id") REFERENCES "edir"."rule_version"("edir_rule_version_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."exemption" ADD CONSTRAINT "exemption_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."exemption" ADD CONSTRAINT "exemption_edir_membership_id_fkey" FOREIGN KEY ("edir_membership_id") REFERENCES "edir"."membership"("edir_membership_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."exemption" ADD CONSTRAINT "exemption_edir_obligation_id_fkey" FOREIGN KEY ("edir_obligation_id") REFERENCES "edir"."contribution_obligation"("edir_obligation_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."exemption" ADD CONSTRAINT "exemption_edir_penalty_id_fkey" FOREIGN KEY ("edir_penalty_id") REFERENCES "edir"."penalty"("edir_penalty_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."exemption" ADD CONSTRAINT "exemption_approved_by_user_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."meeting" ADD CONSTRAINT "meeting_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."meeting" ADD CONSTRAINT "meeting_edir_workspace_id_fkey" FOREIGN KEY ("edir_workspace_id") REFERENCES "edir"."workspace"("edir_workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."attendance" ADD CONSTRAINT "attendance_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."attendance" ADD CONSTRAINT "attendance_edir_meeting_id_fkey" FOREIGN KEY ("edir_meeting_id") REFERENCES "edir"."meeting"("edir_meeting_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."attendance" ADD CONSTRAINT "attendance_edir_membership_id_fkey" FOREIGN KEY ("edir_membership_id") REFERENCES "edir"."membership"("edir_membership_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."governance_decision" ADD CONSTRAINT "governance_decision_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."governance_decision" ADD CONSTRAINT "governance_decision_edir_workspace_id_fkey" FOREIGN KEY ("edir_workspace_id") REFERENCES "edir"."workspace"("edir_workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."governance_decision" ADD CONSTRAINT "governance_decision_edir_meeting_id_fkey" FOREIGN KEY ("edir_meeting_id") REFERENCES "edir"."meeting"("edir_meeting_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."governance_decision" ADD CONSTRAINT "governance_decision_recorded_by_user_id_fkey" FOREIGN KEY ("recorded_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."committee" ADD CONSTRAINT "committee_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."committee" ADD CONSTRAINT "committee_edir_workspace_id_fkey" FOREIGN KEY ("edir_workspace_id") REFERENCES "edir"."workspace"("edir_workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."office_holder_assignment" ADD CONSTRAINT "office_holder_assignment_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."office_holder_assignment" ADD CONSTRAINT "office_holder_assignment_edir_workspace_id_fkey" FOREIGN KEY ("edir_workspace_id") REFERENCES "edir"."workspace"("edir_workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."office_holder_assignment" ADD CONSTRAINT "office_holder_assignment_committee_id_fkey" FOREIGN KEY ("committee_id") REFERENCES "edir"."committee"("committee_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."office_holder_assignment" ADD CONSTRAINT "office_holder_assignment_edir_membership_id_fkey" FOREIGN KEY ("edir_membership_id") REFERENCES "edir"."membership"("edir_membership_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."office_holder_assignment" ADD CONSTRAINT "office_holder_assignment_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."office_holder_assignment" ADD CONSTRAINT "office_holder_assignment_appointed_by_user_id_fkey" FOREIGN KEY ("appointed_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."death_event" ADD CONSTRAINT "death_event_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."death_event" ADD CONSTRAINT "death_event_edir_workspace_id_fkey" FOREIGN KEY ("edir_workspace_id") REFERENCES "edir"."workspace"("edir_workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."death_event" ADD CONSTRAINT "death_event_subject_membership_id_fkey" FOREIGN KEY ("subject_membership_id") REFERENCES "edir"."membership"("edir_membership_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."death_event" ADD CONSTRAINT "death_event_subject_user_id_fkey" FOREIGN KEY ("subject_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."death_event" ADD CONSTRAINT "death_event_reported_by_user_id_fkey" FOREIGN KEY ("reported_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."death_event" ADD CONSTRAINT "death_event_verified_by_user_id_fkey" FOREIGN KEY ("verified_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."event_assistance_assignment" ADD CONSTRAINT "event_assistance_assignment_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."event_assistance_assignment" ADD CONSTRAINT "event_assistance_assignment_tenant_id_edir_workspace_id_fkey" FOREIGN KEY ("tenant_id", "edir_workspace_id") REFERENCES "edir"."workspace"("tenant_id", "edir_workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."event_assistance_assignment" ADD CONSTRAINT "event_assistance_assignment_death_event_id_fkey" FOREIGN KEY ("death_event_id") REFERENCES "edir"."death_event"("death_event_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."event_assistance_assignment" ADD CONSTRAINT "event_assistance_assignment_edir_membership_id_fkey" FOREIGN KEY ("edir_membership_id") REFERENCES "edir"."membership"("edir_membership_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."event_assistance_assignment" ADD CONSTRAINT "event_assistance_assignment_coordinator_membership_id_fkey" FOREIGN KEY ("coordinator_membership_id") REFERENCES "edir"."membership"("edir_membership_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."event_assistance_assignment" ADD CONSTRAINT "event_assistance_assignment_assigned_by_user_id_fkey" FOREIGN KEY ("assigned_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."tirumba_event" ADD CONSTRAINT "tirumba_event_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."tirumba_event" ADD CONSTRAINT "tirumba_event_death_event_id_fkey" FOREIGN KEY ("death_event_id") REFERENCES "edir"."death_event"("death_event_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."tirumba_event" ADD CONSTRAINT "tirumba_event_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."benefit_rule" ADD CONSTRAINT "benefit_rule_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."benefit_rule" ADD CONSTRAINT "benefit_rule_edir_rule_version_id_fkey" FOREIGN KEY ("edir_rule_version_id") REFERENCES "edir"."rule_version"("edir_rule_version_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."benefit_case" ADD CONSTRAINT "benefit_case_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."benefit_case" ADD CONSTRAINT "benefit_case_edir_workspace_id_fkey" FOREIGN KEY ("edir_workspace_id") REFERENCES "edir"."workspace"("edir_workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."benefit_case" ADD CONSTRAINT "benefit_case_death_event_id_fkey" FOREIGN KEY ("death_event_id") REFERENCES "edir"."death_event"("death_event_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."benefit_case" ADD CONSTRAINT "benefit_case_edir_membership_id_fkey" FOREIGN KEY ("edir_membership_id") REFERENCES "edir"."membership"("edir_membership_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."benefit_case" ADD CONSTRAINT "benefit_case_eligible_relationship_id_fkey" FOREIGN KEY ("eligible_relationship_id") REFERENCES "edir"."relationship"("edir_relationship_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."benefit_case" ADD CONSTRAINT "benefit_case_edir_rule_version_id_fkey" FOREIGN KEY ("edir_rule_version_id") REFERENCES "edir"."rule_version"("edir_rule_version_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."benefit_approval" ADD CONSTRAINT "benefit_approval_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."benefit_approval" ADD CONSTRAINT "benefit_approval_benefit_case_id_fkey" FOREIGN KEY ("benefit_case_id") REFERENCES "edir"."benefit_case"("benefit_case_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."benefit_approval" ADD CONSTRAINT "benefit_approval_approver_user_id_fkey" FOREIGN KEY ("approver_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."benefit_fulfillment" ADD CONSTRAINT "benefit_fulfillment_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."benefit_fulfillment" ADD CONSTRAINT "benefit_fulfillment_benefit_case_id_fkey" FOREIGN KEY ("benefit_case_id") REFERENCES "edir"."benefit_case"("benefit_case_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."benefit_fulfillment" ADD CONSTRAINT "benefit_fulfillment_benefit_approval_id_fkey" FOREIGN KEY ("benefit_approval_id") REFERENCES "edir"."benefit_approval"("benefit_approval_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."benefit_fulfillment" ADD CONSTRAINT "benefit_fulfillment_evidence_file_id_fkey" FOREIGN KEY ("evidence_file_id") REFERENCES "records"."file_object"("file_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."historical_register_entry" ADD CONSTRAINT "historical_register_entry_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."historical_register_entry" ADD CONSTRAINT "historical_register_entry_edir_workspace_id_fkey" FOREIGN KEY ("edir_workspace_id") REFERENCES "edir"."workspace"("edir_workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."historical_register_entry" ADD CONSTRAINT "historical_register_entry_edir_membership_id_fkey" FOREIGN KEY ("edir_membership_id") REFERENCES "edir"."membership"("edir_membership_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."historical_register_entry" ADD CONSTRAINT "historical_register_entry_imported_fact_id_fkey" FOREIGN KEY ("imported_fact_id") REFERENCES "records"."imported_fact"("imported_fact_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."workspace" ADD CONSTRAINT "workspace_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."cycle_request" ADD CONSTRAINT "cycle_request_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."cycle_request" ADD CONSTRAINT "cycle_request_equb_workspace_id_fkey" FOREIGN KEY ("equb_workspace_id") REFERENCES "equb"."workspace"("equb_workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."cycle_request" ADD CONSTRAINT "cycle_request_requested_by_user_id_fkey" FOREIGN KEY ("requested_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."template" ADD CONSTRAINT "template_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."template" ADD CONSTRAINT "template_equb_workspace_id_fkey" FOREIGN KEY ("equb_workspace_id") REFERENCES "equb"."workspace"("equb_workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."cycle" ADD CONSTRAINT "cycle_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."cycle" ADD CONSTRAINT "cycle_equb_workspace_id_fkey" FOREIGN KEY ("equb_workspace_id") REFERENCES "equb"."workspace"("equb_workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."cycle" ADD CONSTRAINT "cycle_equb_template_id_fkey" FOREIGN KEY ("equb_template_id") REFERENCES "equb"."template"("equb_template_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."cycle" ADD CONSTRAINT "cycle_predecessor_cycle_id_fkey" FOREIGN KEY ("predecessor_cycle_id") REFERENCES "equb"."cycle"("equb_cycle_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."cycle_rule_snapshot" ADD CONSTRAINT "cycle_rule_snapshot_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."cycle_rule_snapshot" ADD CONSTRAINT "cycle_rule_snapshot_equb_cycle_id_fkey" FOREIGN KEY ("equb_cycle_id") REFERENCES "equb"."cycle"("equb_cycle_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."cycle_participation" ADD CONSTRAINT "cycle_participation_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."cycle_participation" ADD CONSTRAINT "cycle_participation_equb_cycle_id_fkey" FOREIGN KEY ("equb_cycle_id") REFERENCES "equb"."cycle"("equb_cycle_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."cycle_participation" ADD CONSTRAINT "cycle_participation_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."payout_signature" ADD CONSTRAINT "payout_signature_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."payout_signature" ADD CONSTRAINT "payout_signature_signed_by_user_id_fkey" FOREIGN KEY ("signed_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."payout_signature" ADD CONSTRAINT "payout_signature_signatory_user_id_fkey" FOREIGN KEY ("signatory_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."draw_participant" ADD CONSTRAINT "draw_participant_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."draw_participant" ADD CONSTRAINT "draw_participant_selection_result_id_fkey" FOREIGN KEY ("selection_result_id") REFERENCES "equb"."selection_result"("selection_result_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."draw_participant" ADD CONSTRAINT "draw_participant_cycle_participation_id_fkey" FOREIGN KEY ("cycle_participation_id") REFERENCES "equb"."cycle_participation"("cycle_participation_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."saving_penalty" ADD CONSTRAINT "saving_penalty_obligation_identity_id_fkey" FOREIGN KEY ("obligation_identity_id") REFERENCES "finance"."obligation_identity"("obligation_identity_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."saving_penalty" ADD CONSTRAINT "saving_penalty_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."saving_penalty" ADD CONSTRAINT "saving_penalty_equb_cycle_id_fkey" FOREIGN KEY ("equb_cycle_id") REFERENCES "equb"."cycle"("equb_cycle_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."saving_penalty" ADD CONSTRAINT "saving_penalty_cycle_participation_id_fkey" FOREIGN KEY ("cycle_participation_id") REFERENCES "equb"."cycle_participation"("cycle_participation_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."saving_penalty" ADD CONSTRAINT "saving_penalty_equb_obligation_id_fkey" FOREIGN KEY ("equb_obligation_id") REFERENCES "equb"."contribution_schedule_item"("equb_obligation_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."saving_penalty" ADD CONSTRAINT "saving_penalty_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."saving_penalty" ADD CONSTRAINT "saving_penalty_waived_by_user_id_fkey" FOREIGN KEY ("waived_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."saving_payment_request" ADD CONSTRAINT "saving_payment_request_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."saving_payment_request" ADD CONSTRAINT "saving_payment_request_equb_cycle_id_fkey" FOREIGN KEY ("equb_cycle_id") REFERENCES "equb"."cycle"("equb_cycle_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."saving_payment_request" ADD CONSTRAINT "saving_payment_request_cycle_participation_id_fkey" FOREIGN KEY ("cycle_participation_id") REFERENCES "equb"."cycle_participation"("cycle_participation_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."saving_payment_request" ADD CONSTRAINT "saving_payment_request_submitted_by_user_id_fkey" FOREIGN KEY ("submitted_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."saving_payment_request" ADD CONSTRAINT "saving_payment_request_reviewed_by_user_id_fkey" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."saving_payment_request" ADD CONSTRAINT "saving_payment_request_approved_payment_id_fkey" FOREIGN KEY ("approved_payment_id") REFERENCES "finance"."payment"("payment_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."saving_payment_request" ADD CONSTRAINT "saving_payment_request_evidence_file_id_fkey" FOREIGN KEY ("evidence_file_id") REFERENCES "records"."file_object"("file_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."position_share_holder" ADD CONSTRAINT "position_share_holder_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."position_share_holder" ADD CONSTRAINT "position_share_holder_equb_cycle_id_fkey" FOREIGN KEY ("equb_cycle_id") REFERENCES "equb"."cycle"("equb_cycle_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."position_share_holder" ADD CONSTRAINT "position_share_holder_primary_participation_id_fkey" FOREIGN KEY ("primary_participation_id") REFERENCES "equb"."cycle_participation"("cycle_participation_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."position_share_holder" ADD CONSTRAINT "position_share_holder_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."participation_history" ADD CONSTRAINT "participation_history_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."participation_history" ADD CONSTRAINT "participation_history_cycle_participation_id_fkey" FOREIGN KEY ("cycle_participation_id") REFERENCES "equb"."cycle_participation"("cycle_participation_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."participation_history" ADD CONSTRAINT "participation_history_changed_by_user_id_fkey" FOREIGN KEY ("changed_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."contribution_schedule_item" ADD CONSTRAINT "contribution_schedule_item_obligation_identity_id_fkey" FOREIGN KEY ("obligation_identity_id") REFERENCES "finance"."obligation_identity"("obligation_identity_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."contribution_schedule_item" ADD CONSTRAINT "contribution_schedule_item_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."contribution_schedule_item" ADD CONSTRAINT "contribution_schedule_item_cycle_participation_id_fkey" FOREIGN KEY ("cycle_participation_id") REFERENCES "equb"."cycle_participation"("cycle_participation_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."contribution_schedule_item" ADD CONSTRAINT "contribution_schedule_item_equb_cycle_id_fkey" FOREIGN KEY ("equb_cycle_id") REFERENCES "equb"."cycle"("equb_cycle_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."selection_result" ADD CONSTRAINT "selection_result_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."selection_result" ADD CONSTRAINT "selection_result_equb_cycle_id_fkey" FOREIGN KEY ("equb_cycle_id") REFERENCES "equb"."cycle"("equb_cycle_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."selection_result" ADD CONSTRAINT "selection_result_selected_participation_id_fkey" FOREIGN KEY ("selected_participation_id") REFERENCES "equb"."cycle_participation"("cycle_participation_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."selection_result" ADD CONSTRAINT "selection_result_recorded_by_user_id_fkey" FOREIGN KEY ("recorded_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."selection_result" ADD CONSTRAINT "selection_result_approved_by_user_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."selection_result" ADD CONSTRAINT "selection_result_correction_of_selection_result_id_fkey" FOREIGN KEY ("correction_of_selection_result_id") REFERENCES "equb"."selection_result"("selection_result_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."turn_assignment" ADD CONSTRAINT "turn_assignment_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."turn_assignment" ADD CONSTRAINT "turn_assignment_equb_cycle_id_fkey" FOREIGN KEY ("equb_cycle_id") REFERENCES "equb"."cycle"("equb_cycle_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."turn_assignment" ADD CONSTRAINT "turn_assignment_cycle_participation_id_fkey" FOREIGN KEY ("cycle_participation_id") REFERENCES "equb"."cycle_participation"("cycle_participation_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."turn_assignment" ADD CONSTRAINT "turn_assignment_selection_result_id_fkey" FOREIGN KEY ("selection_result_id") REFERENCES "equb"."selection_result"("selection_result_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."turn_assignment" ADD CONSTRAINT "turn_assignment_supersedes_turn_assignment_id_fkey" FOREIGN KEY ("supersedes_turn_assignment_id") REFERENCES "equb"."turn_assignment"("equb_turn_assignment_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."payout_authorization" ADD CONSTRAINT "payout_authorization_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."payout_authorization" ADD CONSTRAINT "payout_authorization_equb_cycle_id_fkey" FOREIGN KEY ("equb_cycle_id") REFERENCES "equb"."cycle"("equb_cycle_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."payout_authorization" ADD CONSTRAINT "payout_authorization_cycle_participation_id_fkey" FOREIGN KEY ("cycle_participation_id") REFERENCES "equb"."cycle_participation"("cycle_participation_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."payout_authorization" ADD CONSTRAINT "payout_authorization_equb_turn_assignment_id_fkey" FOREIGN KEY ("equb_turn_assignment_id") REFERENCES "equb"."turn_assignment"("equb_turn_assignment_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."payout_authorization" ADD CONSTRAINT "payout_authorization_approver_user_id_fkey" FOREIGN KEY ("approver_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."payout_fulfillment" ADD CONSTRAINT "payout_fulfillment_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."payout_fulfillment" ADD CONSTRAINT "payout_fulfillment_payout_authorization_id_fkey" FOREIGN KEY ("payout_authorization_id") REFERENCES "equb"."payout_authorization"("payout_authorization_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."cycle_reconciliation" ADD CONSTRAINT "cycle_reconciliation_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."cycle_reconciliation" ADD CONSTRAINT "cycle_reconciliation_equb_cycle_id_fkey" FOREIGN KEY ("equb_cycle_id") REFERENCES "equb"."cycle"("equb_cycle_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."cycle_reconciliation" ADD CONSTRAINT "cycle_reconciliation_closed_by_user_id_fkey" FOREIGN KEY ("closed_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."cycle_expense" ADD CONSTRAINT "cycle_expense_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."cycle_expense" ADD CONSTRAINT "cycle_expense_equb_cycle_id_fkey" FOREIGN KEY ("equb_cycle_id") REFERENCES "equb"."cycle"("equb_cycle_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."cycle_expense" ADD CONSTRAINT "cycle_expense_recorded_by_user_id_fkey" FOREIGN KEY ("recorded_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."cycle_income" ADD CONSTRAINT "cycle_income_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."cycle_income" ADD CONSTRAINT "cycle_income_equb_cycle_id_fkey" FOREIGN KEY ("equb_cycle_id") REFERENCES "equb"."cycle"("equb_cycle_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."cycle_income" ADD CONSTRAINT "cycle_income_recorded_by_user_id_fkey" FOREIGN KEY ("recorded_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance"."payment" ADD CONSTRAINT "payment_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance"."payment" ADD CONSTRAINT "payment_payer_user_id_fkey" FOREIGN KEY ("payer_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance"."payment" ADD CONSTRAINT "payment_recorded_by_user_id_fkey" FOREIGN KEY ("recorded_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance"."payment_allocation" ADD CONSTRAINT "payment_allocation_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance"."payment_allocation" ADD CONSTRAINT "payment_allocation_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "finance"."payment"("payment_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance"."payment_allocation" ADD CONSTRAINT "payment_allocation_obligation_identity_id_fkey" FOREIGN KEY ("obligation_identity_id") REFERENCES "finance"."obligation_identity"("obligation_identity_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance"."payment_evidence" ADD CONSTRAINT "payment_evidence_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance"."payment_evidence" ADD CONSTRAINT "payment_evidence_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "finance"."payment"("payment_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance"."payment_evidence" ADD CONSTRAINT "payment_evidence_captured_by_user_id_fkey" FOREIGN KEY ("captured_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance"."payment_evidence" ADD CONSTRAINT "payment_evidence_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "records"."file_object"("file_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance"."receipt" ADD CONSTRAINT "receipt_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance"."receipt" ADD CONSTRAINT "receipt_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "finance"."payment"("payment_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance"."collection_reconciliation" ADD CONSTRAINT "collection_reconciliation_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance"."collection_reconciliation" ADD CONSTRAINT "collection_reconciliation_collection_reference_id_fkey" FOREIGN KEY ("collection_reference_id") REFERENCES "finance"."collection_reference"("collection_reference_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance"."collection_reconciliation" ADD CONSTRAINT "collection_reconciliation_resolved_by_user_id_fkey" FOREIGN KEY ("resolved_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance"."financial_adjustment" ADD CONSTRAINT "financial_adjustment_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance"."financial_adjustment" ADD CONSTRAINT "financial_adjustment_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records"."file_object" ADD CONSTRAINT "file_object_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records"."file_object" ADD CONSTRAINT "file_object_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records"."file_association" ADD CONSTRAINT "file_association_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records"."file_association" ADD CONSTRAINT "file_association_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "records"."file_object"("file_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comms"."communication_event" ADD CONSTRAINT "communication_event_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comms"."communication_event" ADD CONSTRAINT "communication_event_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comms"."recipient_snapshot" ADD CONSTRAINT "recipient_snapshot_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comms"."recipient_snapshot" ADD CONSTRAINT "recipient_snapshot_communication_event_id_fkey" FOREIGN KEY ("communication_event_id") REFERENCES "comms"."communication_event"("communication_event_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comms"."recipient_snapshot" ADD CONSTRAINT "recipient_snapshot_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comms"."delivery_attempt" ADD CONSTRAINT "delivery_attempt_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comms"."delivery_attempt" ADD CONSTRAINT "delivery_attempt_recipient_snapshot_id_fkey" FOREIGN KEY ("recipient_snapshot_id") REFERENCES "comms"."recipient_snapshot"("recipient_snapshot_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comms"."acknowledgement" ADD CONSTRAINT "acknowledgement_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comms"."acknowledgement" ADD CONSTRAINT "acknowledgement_communication_event_id_fkey" FOREIGN KEY ("communication_event_id") REFERENCES "comms"."communication_event"("communication_event_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comms"."acknowledgement" ADD CONSTRAINT "acknowledgement_recipient_snapshot_id_fkey" FOREIGN KEY ("recipient_snapshot_id") REFERENCES "comms"."recipient_snapshot"("recipient_snapshot_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comms"."notification_preference" ADD CONSTRAINT "notification_preference_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comms"."notification_preference" ADD CONSTRAINT "notification_preference_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records"."import_batch" ADD CONSTRAINT "import_batch_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records"."import_batch" ADD CONSTRAINT "import_batch_operator_user_id_fkey" FOREIGN KEY ("operator_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records"."source_record" ADD CONSTRAINT "source_record_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records"."source_record" ADD CONSTRAINT "source_record_import_batch_id_fkey" FOREIGN KEY ("import_batch_id") REFERENCES "records"."import_batch"("import_batch_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records"."source_record" ADD CONSTRAINT "source_record_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "records"."file_object"("file_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records"."imported_fact" ADD CONSTRAINT "imported_fact_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records"."imported_fact" ADD CONSTRAINT "imported_fact_import_batch_id_fkey" FOREIGN KEY ("import_batch_id") REFERENCES "records"."import_batch"("import_batch_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records"."imported_fact" ADD CONSTRAINT "imported_fact_source_record_id_fkey" FOREIGN KEY ("source_record_id") REFERENCES "records"."source_record"("source_record_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records"."imported_fact" ADD CONSTRAINT "imported_fact_entered_by_user_id_fkey" FOREIGN KEY ("entered_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records"."verification_record" ADD CONSTRAINT "verification_record_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records"."verification_record" ADD CONSTRAINT "verification_record_imported_fact_id_fkey" FOREIGN KEY ("imported_fact_id") REFERENCES "records"."imported_fact"("imported_fact_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records"."verification_record" ADD CONSTRAINT "verification_record_verifier_user_id_fkey" FOREIGN KEY ("verifier_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records"."verification_record" ADD CONSTRAINT "verification_record_evidence_file_id_fkey" FOREIGN KEY ("evidence_file_id") REFERENCES "records"."file_object"("file_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records"."import_correction" ADD CONSTRAINT "import_correction_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records"."import_correction" ADD CONSTRAINT "import_correction_imported_fact_id_fkey" FOREIGN KEY ("imported_fact_id") REFERENCES "records"."imported_fact"("imported_fact_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records"."import_correction" ADD CONSTRAINT "import_correction_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records"."duplicate_candidate" ADD CONSTRAINT "duplicate_candidate_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records"."duplicate_candidate" ADD CONSTRAINT "duplicate_candidate_import_batch_id_fkey" FOREIGN KEY ("import_batch_id") REFERENCES "records"."import_batch"("import_batch_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records"."duplicate_candidate" ADD CONSTRAINT "duplicate_candidate_source_record_id_fkey" FOREIGN KEY ("source_record_id") REFERENCES "records"."source_record"("source_record_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records"."duplicate_candidate" ADD CONSTRAINT "duplicate_candidate_imported_fact_id_fkey" FOREIGN KEY ("imported_fact_id") REFERENCES "records"."imported_fact"("imported_fact_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records"."duplicate_candidate" ADD CONSTRAINT "duplicate_candidate_reviewer_user_id_fkey" FOREIGN KEY ("reviewer_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync"."device_data_scope" ADD CONSTRAINT "device_data_scope_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "platform"."device"("device_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync"."device_data_scope" ADD CONSTRAINT "device_data_scope_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync"."sync_operation" ADD CONSTRAINT "sync_operation_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync"."sync_operation" ADD CONSTRAINT "sync_operation_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "platform"."device"("device_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync"."idempotency_record" ADD CONSTRAINT "idempotency_record_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync"."idempotency_record" ADD CONSTRAINT "idempotency_record_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "platform"."device"("device_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync"."sync_conflict" ADD CONSTRAINT "sync_conflict_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync"."sync_conflict" ADD CONSTRAINT "sync_conflict_sync_operation_id_fkey" FOREIGN KEY ("sync_operation_id") REFERENCES "sync"."sync_operation"("sync_operation_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync"."conflict_resolution" ADD CONSTRAINT "conflict_resolution_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync"."conflict_resolution" ADD CONSTRAINT "conflict_resolution_sync_conflict_id_fkey" FOREIGN KEY ("sync_conflict_id") REFERENCES "sync"."sync_conflict"("sync_conflict_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync"."conflict_resolution" ADD CONSTRAINT "conflict_resolution_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync"."conflict_resolution" ADD CONSTRAINT "conflict_resolution_resulting_operation_id_fkey" FOREIGN KEY ("resulting_operation_id") REFERENCES "sync"."sync_operation"("sync_operation_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync"."sync_cursor" ADD CONSTRAINT "sync_cursor_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync"."sync_cursor" ADD CONSTRAINT "sync_cursor_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "platform"."device"("device_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit"."audit_event" ADD CONSTRAINT "audit_event_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit"."audit_event" ADD CONSTRAINT "audit_event_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit"."audit_event" ADD CONSTRAINT "audit_event_effective_actor_user_id_fkey" FOREIGN KEY ("effective_actor_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit"."trust_event" ADD CONSTRAINT "trust_event_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit"."trust_event" ADD CONSTRAINT "trust_event_audit_event_id_fkey" FOREIGN KEY ("audit_event_id") REFERENCES "audit"."audit_event"("audit_event_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit"."trust_event" ADD CONSTRAINT "trust_event_prior_trust_event_id_fkey" FOREIGN KEY ("prior_trust_event_id") REFERENCES "audit"."trust_event"("trust_event_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit"."trust_event" ADD CONSTRAINT "trust_event_correction_of_trust_event_id_fkey" FOREIGN KEY ("correction_of_trust_event_id") REFERENCES "audit"."trust_event"("trust_event_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit"."audit_access_record" ADD CONSTRAINT "audit_access_record_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit"."audit_access_record" ADD CONSTRAINT "audit_access_record_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit"."audit_access_record" ADD CONSTRAINT "audit_access_record_support_case_id_fkey" FOREIGN KEY ("support_case_id") REFERENCES "platform"."support_case"("support_case_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- RenameIndex
ALTER INDEX "auth"."auth_user_username_key" RENAME TO "user_username_key";

-- RenameIndex
ALTER INDEX "edir"."uq_edir_contribution_schedule_identity" RENAME TO "contribution_schedule_tenant_id_edir_workspace_id_schedule__key";

-- RenameIndex
ALTER INDEX "edir"."uq_edir_contribution_schedule_workspace_version" RENAME TO "contribution_schedule_tenant_id_edir_workspace_id_version_n_key";

-- RenameIndex
ALTER INDEX "edir"."uq_edir_custom_setting_identity" RENAME TO "custom_setting_tenant_id_edir_workspace_id_setting_id_key";

-- RenameIndex
ALTER INDEX "edir"."uq_edir_custom_setting_version" RENAME TO "custom_setting_version_tenant_id_edir_workspace_id_setting__key";

-- RenameIndex
ALTER INDEX "edir"."uq_edir_membership_workspace_user" RENAME TO "membership_edir_workspace_id_user_id_key";

-- RenameIndex
ALTER INDEX "equb"."uq_equb_saving_penalty_identity" RENAME TO "saving_penalty_obligation_identity_id_key";
