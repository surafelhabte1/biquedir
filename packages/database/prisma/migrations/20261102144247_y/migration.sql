-- DropForeignKey
ALTER TABLE "audit"."audit_access_record" DROP CONSTRAINT "audit_access_record_support_case_id_fkey";

-- DropForeignKey
ALTER TABLE "audit"."audit_access_record" DROP CONSTRAINT "audit_access_record_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "audit"."audit_access_record" DROP CONSTRAINT "audit_access_record_user_id_fkey";

-- DropForeignKey
ALTER TABLE "audit"."audit_event" DROP CONSTRAINT "audit_event_actor_user_id_fkey";

-- DropForeignKey
ALTER TABLE "audit"."audit_event" DROP CONSTRAINT "audit_event_effective_actor_user_id_fkey";

-- DropForeignKey
ALTER TABLE "audit"."audit_event" DROP CONSTRAINT "audit_event_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "audit"."trust_event" DROP CONSTRAINT "trust_event_audit_event_id_fkey";

-- DropForeignKey
ALTER TABLE "audit"."trust_event" DROP CONSTRAINT "trust_event_correction_of_trust_event_id_fkey";

-- DropForeignKey
ALTER TABLE "audit"."trust_event" DROP CONSTRAINT "trust_event_prior_trust_event_id_fkey";

-- DropForeignKey
ALTER TABLE "audit"."trust_event" DROP CONSTRAINT "trust_event_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "comms"."acknowledgement" DROP CONSTRAINT "acknowledgement_communication_event_id_fkey";

-- DropForeignKey
ALTER TABLE "comms"."acknowledgement" DROP CONSTRAINT "acknowledgement_recipient_snapshot_id_fkey";

-- DropForeignKey
ALTER TABLE "comms"."acknowledgement" DROP CONSTRAINT "acknowledgement_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "comms"."communication_event" DROP CONSTRAINT "communication_event_created_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "comms"."communication_event" DROP CONSTRAINT "communication_event_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "comms"."delivery_attempt" DROP CONSTRAINT "delivery_attempt_recipient_snapshot_id_fkey";

-- DropForeignKey
ALTER TABLE "comms"."delivery_attempt" DROP CONSTRAINT "delivery_attempt_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "comms"."notification_preference" DROP CONSTRAINT "notification_preference_person_id_fkey";

-- DropForeignKey
ALTER TABLE "comms"."notification_preference" DROP CONSTRAINT "notification_preference_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "comms"."notification_preference" DROP CONSTRAINT "notification_preference_user_id_fkey";

-- DropForeignKey
ALTER TABLE "comms"."recipient_snapshot" DROP CONSTRAINT "recipient_snapshot_communication_event_id_fkey";

-- DropForeignKey
ALTER TABLE "comms"."recipient_snapshot" DROP CONSTRAINT "recipient_snapshot_person_id_fkey";

-- DropForeignKey
ALTER TABLE "comms"."recipient_snapshot" DROP CONSTRAINT "recipient_snapshot_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."attendance" DROP CONSTRAINT "attendance_edir_meeting_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."attendance" DROP CONSTRAINT "attendance_edir_membership_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."attendance" DROP CONSTRAINT "attendance_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_approval" DROP CONSTRAINT "benefit_approval_approver_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_approval" DROP CONSTRAINT "benefit_approval_benefit_case_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_approval" DROP CONSTRAINT "benefit_approval_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_case" DROP CONSTRAINT "benefit_case_death_event_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_case" DROP CONSTRAINT "benefit_case_edir_membership_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_case" DROP CONSTRAINT "benefit_case_edir_rule_version_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_case" DROP CONSTRAINT "benefit_case_edir_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_case" DROP CONSTRAINT "benefit_case_eligible_relationship_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_case" DROP CONSTRAINT "benefit_case_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_fulfillment" DROP CONSTRAINT "benefit_fulfillment_benefit_approval_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_fulfillment" DROP CONSTRAINT "benefit_fulfillment_benefit_case_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_fulfillment" DROP CONSTRAINT "benefit_fulfillment_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_rule" DROP CONSTRAINT "benefit_rule_edir_rule_version_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."benefit_rule" DROP CONSTRAINT "benefit_rule_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."bylaw_history" DROP CONSTRAINT "bylaw_history_actor_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."bylaw_history" DROP CONSTRAINT "bylaw_history_tenant_id_edir_workspace_id_bylaw_version_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."bylaw_version" DROP CONSTRAINT "bylaw_version_adopted_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."bylaw_version" DROP CONSTRAINT "bylaw_version_created_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."bylaw_version" DROP CONSTRAINT "bylaw_version_tenant_id_edir_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."committee" DROP CONSTRAINT "committee_edir_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."committee" DROP CONSTRAINT "committee_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."contribution_obligation" DROP CONSTRAINT "contribution_obligation_edir_membership_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."contribution_obligation" DROP CONSTRAINT "contribution_obligation_edir_rule_version_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."contribution_obligation" DROP CONSTRAINT "contribution_obligation_obligation_identity_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."contribution_obligation" DROP CONSTRAINT "contribution_obligation_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."death_event" DROP CONSTRAINT "death_event_edir_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."death_event" DROP CONSTRAINT "death_event_reported_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."death_event" DROP CONSTRAINT "death_event_subject_membership_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."death_event" DROP CONSTRAINT "death_event_subject_person_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."death_event" DROP CONSTRAINT "death_event_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."death_event" DROP CONSTRAINT "death_event_verified_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."exemption" DROP CONSTRAINT "exemption_approved_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."exemption" DROP CONSTRAINT "exemption_edir_membership_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."exemption" DROP CONSTRAINT "exemption_edir_obligation_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."exemption" DROP CONSTRAINT "exemption_edir_penalty_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."exemption" DROP CONSTRAINT "exemption_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."governance_decision" DROP CONSTRAINT "governance_decision_edir_meeting_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."governance_decision" DROP CONSTRAINT "governance_decision_edir_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."governance_decision" DROP CONSTRAINT "governance_decision_recorded_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."governance_decision" DROP CONSTRAINT "governance_decision_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."historical_register_entry" DROP CONSTRAINT "fk_edir_historical_imported_fact";

-- DropForeignKey
ALTER TABLE "edir"."historical_register_entry" DROP CONSTRAINT "historical_register_entry_edir_membership_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."historical_register_entry" DROP CONSTRAINT "historical_register_entry_edir_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."historical_register_entry" DROP CONSTRAINT "historical_register_entry_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."meeting" DROP CONSTRAINT "meeting_edir_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."meeting" DROP CONSTRAINT "meeting_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."membership" DROP CONSTRAINT "membership_edir_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."membership" DROP CONSTRAINT "membership_person_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."membership" DROP CONSTRAINT "membership_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."membership_history" DROP CONSTRAINT "membership_history_changed_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."membership_history" DROP CONSTRAINT "membership_history_edir_membership_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."membership_history" DROP CONSTRAINT "membership_history_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."office_holder_assignment" DROP CONSTRAINT "office_holder_assignment_appointed_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."office_holder_assignment" DROP CONSTRAINT "office_holder_assignment_committee_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."office_holder_assignment" DROP CONSTRAINT "office_holder_assignment_edir_membership_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."office_holder_assignment" DROP CONSTRAINT "office_holder_assignment_edir_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."office_holder_assignment" DROP CONSTRAINT "office_holder_assignment_person_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."office_holder_assignment" DROP CONSTRAINT "office_holder_assignment_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."penalty" DROP CONSTRAINT "penalty_edir_membership_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."penalty" DROP CONSTRAINT "penalty_edir_obligation_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."penalty" DROP CONSTRAINT "penalty_edir_rule_version_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."penalty" DROP CONSTRAINT "penalty_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."relationship" DROP CONSTRAINT "relationship_edir_membership_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."relationship" DROP CONSTRAINT "relationship_edir_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."relationship" DROP CONSTRAINT "relationship_related_person_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."relationship" DROP CONSTRAINT "relationship_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."relationship" DROP CONSTRAINT "relationship_verified_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."relationship_history" DROP CONSTRAINT "relationship_history_actor_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."relationship_history" DROP CONSTRAINT "relationship_history_tenant_id_edir_workspace_id_edir_rela_fkey";

-- DropForeignKey
ALTER TABLE "edir"."rule_version" DROP CONSTRAINT "rule_version_created_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."rule_version" DROP CONSTRAINT "rule_version_edir_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."rule_version" DROP CONSTRAINT "rule_version_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."tirumba_event" DROP CONSTRAINT "tirumba_event_created_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."tirumba_event" DROP CONSTRAINT "tirumba_event_death_event_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."tirumba_event" DROP CONSTRAINT "tirumba_event_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "edir"."workspace" DROP CONSTRAINT "workspace_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."attendance" DROP CONSTRAINT "attendance_cycle_participation_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."attendance" DROP CONSTRAINT "attendance_equb_session_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."attendance" DROP CONSTRAINT "attendance_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."contribution_schedule_item" DROP CONSTRAINT "contribution_schedule_item_cycle_participation_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."contribution_schedule_item" DROP CONSTRAINT "contribution_schedule_item_equb_cycle_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."contribution_schedule_item" DROP CONSTRAINT "contribution_schedule_item_obligation_identity_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."contribution_schedule_item" DROP CONSTRAINT "contribution_schedule_item_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle" DROP CONSTRAINT "cycle_equb_template_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle" DROP CONSTRAINT "cycle_equb_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle" DROP CONSTRAINT "cycle_predecessor_cycle_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle" DROP CONSTRAINT "cycle_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle" DROP CONSTRAINT "fk_equb_cycle_template_scope";

-- DropForeignKey
ALTER TABLE "equb"."cycle" DROP CONSTRAINT "fk_equb_cycle_workspace_scope";

-- DropForeignKey
ALTER TABLE "equb"."cycle_participation" DROP CONSTRAINT "cycle_participation_equb_cycle_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle_participation" DROP CONSTRAINT "cycle_participation_person_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle_participation" DROP CONSTRAINT "cycle_participation_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle_participation" DROP CONSTRAINT "fk_equb_participation_cycle_scope";

-- DropForeignKey
ALTER TABLE "equb"."cycle_reconciliation" DROP CONSTRAINT "cycle_reconciliation_closed_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle_reconciliation" DROP CONSTRAINT "cycle_reconciliation_equb_cycle_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle_reconciliation" DROP CONSTRAINT "cycle_reconciliation_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle_rule_snapshot" DROP CONSTRAINT "cycle_rule_snapshot_equb_cycle_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle_rule_snapshot" DROP CONSTRAINT "cycle_rule_snapshot_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."cycle_rule_snapshot" DROP CONSTRAINT "fk_equb_snapshot_cycle_scope";

-- DropForeignKey
ALTER TABLE "equb"."hospitality_contribution" DROP CONSTRAINT "hospitality_contribution_cycle_participation_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."hospitality_contribution" DROP CONSTRAINT "hospitality_contribution_equb_session_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."hospitality_contribution" DROP CONSTRAINT "hospitality_contribution_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."participation_history" DROP CONSTRAINT "participation_history_changed_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."participation_history" DROP CONSTRAINT "participation_history_cycle_participation_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."participation_history" DROP CONSTRAINT "participation_history_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."payout_authorization" DROP CONSTRAINT "payout_authorization_approver_user_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."payout_authorization" DROP CONSTRAINT "payout_authorization_cycle_participation_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."payout_authorization" DROP CONSTRAINT "payout_authorization_equb_cycle_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."payout_authorization" DROP CONSTRAINT "payout_authorization_equb_turn_assignment_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."payout_authorization" DROP CONSTRAINT "payout_authorization_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."payout_fulfillment" DROP CONSTRAINT "payout_fulfillment_payout_authorization_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."payout_fulfillment" DROP CONSTRAINT "payout_fulfillment_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."selection_result" DROP CONSTRAINT "selection_result_approved_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."selection_result" DROP CONSTRAINT "selection_result_correction_of_selection_result_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."selection_result" DROP CONSTRAINT "selection_result_equb_cycle_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."selection_result" DROP CONSTRAINT "selection_result_equb_session_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."selection_result" DROP CONSTRAINT "selection_result_recorded_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."selection_result" DROP CONSTRAINT "selection_result_selected_participation_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."selection_result" DROP CONSTRAINT "selection_result_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."session" DROP CONSTRAINT "session_equb_cycle_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."session" DROP CONSTRAINT "session_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."template" DROP CONSTRAINT "fk_equb_template_workspace_scope";

-- DropForeignKey
ALTER TABLE "equb"."template" DROP CONSTRAINT "template_equb_workspace_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."template" DROP CONSTRAINT "template_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."turn_assignment" DROP CONSTRAINT "turn_assignment_cycle_participation_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."turn_assignment" DROP CONSTRAINT "turn_assignment_equb_cycle_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."turn_assignment" DROP CONSTRAINT "turn_assignment_selection_result_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."turn_assignment" DROP CONSTRAINT "turn_assignment_supersedes_turn_assignment_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."turn_assignment" DROP CONSTRAINT "turn_assignment_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "equb"."workspace" DROP CONSTRAINT "workspace_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."collection_reconciliation" DROP CONSTRAINT "collection_reconciliation_collection_reference_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."collection_reconciliation" DROP CONSTRAINT "collection_reconciliation_resolved_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."collection_reconciliation" DROP CONSTRAINT "collection_reconciliation_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."collection_reference" DROP CONSTRAINT "collection_reference_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."collection_reference" DROP CONSTRAINT "fk_collection_edir_meeting";

-- DropForeignKey
ALTER TABLE "finance"."collection_reference" DROP CONSTRAINT "fk_collection_equb_session";

-- DropForeignKey
ALTER TABLE "finance"."financial_adjustment" DROP CONSTRAINT "financial_adjustment_actor_user_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."financial_adjustment" DROP CONSTRAINT "financial_adjustment_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."obligation_identity" DROP CONSTRAINT "obligation_identity_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."payment" DROP CONSTRAINT "payment_payer_person_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."payment" DROP CONSTRAINT "payment_recorded_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."payment" DROP CONSTRAINT "payment_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."payment_allocation" DROP CONSTRAINT "payment_allocation_obligation_identity_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."payment_allocation" DROP CONSTRAINT "payment_allocation_payment_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."payment_allocation" DROP CONSTRAINT "payment_allocation_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."payment_evidence" DROP CONSTRAINT "fk_payment_evidence_file";

-- DropForeignKey
ALTER TABLE "finance"."payment_evidence" DROP CONSTRAINT "payment_evidence_captured_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."payment_evidence" DROP CONSTRAINT "payment_evidence_payment_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."payment_evidence" DROP CONSTRAINT "payment_evidence_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."receipt" DROP CONSTRAINT "receipt_payment_id_fkey";

-- DropForeignKey
ALTER TABLE "finance"."receipt" DROP CONSTRAINT "receipt_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."device" DROP CONSTRAINT "device_registered_user_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."device" DROP CONSTRAINT "device_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."person" DROP CONSTRAINT "person_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."role" DROP CONSTRAINT "role_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."role_assignment" DROP CONSTRAINT "role_assignment_assigned_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."role_assignment" DROP CONSTRAINT "role_assignment_role_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."role_assignment" DROP CONSTRAINT "role_assignment_tenant_access_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."role_assignment" DROP CONSTRAINT "role_assignment_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."role_assignment" DROP CONSTRAINT "role_assignment_user_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."role_permission" DROP CONSTRAINT "role_permission_permission_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."role_permission" DROP CONSTRAINT "role_permission_role_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."support_access_grant" DROP CONSTRAINT "support_access_grant_operator_user_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."support_access_grant" DROP CONSTRAINT "support_access_grant_revoked_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."support_access_grant" DROP CONSTRAINT "support_access_grant_support_case_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."support_access_grant" DROP CONSTRAINT "support_access_grant_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."support_case" DROP CONSTRAINT "support_case_approved_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."support_case" DROP CONSTRAINT "support_case_requested_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."support_case" DROP CONSTRAINT "support_case_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."tenant_access" DROP CONSTRAINT "tenant_access_granted_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."tenant_access" DROP CONSTRAINT "tenant_access_person_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."tenant_access" DROP CONSTRAINT "tenant_access_revoked_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."tenant_access" DROP CONSTRAINT "tenant_access_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "platform"."tenant_access" DROP CONSTRAINT "tenant_access_user_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."duplicate_candidate" DROP CONSTRAINT "duplicate_candidate_import_batch_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."duplicate_candidate" DROP CONSTRAINT "duplicate_candidate_imported_fact_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."duplicate_candidate" DROP CONSTRAINT "duplicate_candidate_reviewer_user_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."duplicate_candidate" DROP CONSTRAINT "duplicate_candidate_source_record_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."duplicate_candidate" DROP CONSTRAINT "duplicate_candidate_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."file_association" DROP CONSTRAINT "file_association_file_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."file_association" DROP CONSTRAINT "file_association_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."file_object" DROP CONSTRAINT "file_object_created_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."file_object" DROP CONSTRAINT "file_object_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."import_batch" DROP CONSTRAINT "import_batch_operator_user_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."import_batch" DROP CONSTRAINT "import_batch_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."import_correction" DROP CONSTRAINT "import_correction_actor_user_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."import_correction" DROP CONSTRAINT "import_correction_imported_fact_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."import_correction" DROP CONSTRAINT "import_correction_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."imported_fact" DROP CONSTRAINT "imported_fact_entered_by_user_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."imported_fact" DROP CONSTRAINT "imported_fact_import_batch_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."imported_fact" DROP CONSTRAINT "imported_fact_source_record_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."imported_fact" DROP CONSTRAINT "imported_fact_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."source_record" DROP CONSTRAINT "source_record_file_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."source_record" DROP CONSTRAINT "source_record_import_batch_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."source_record" DROP CONSTRAINT "source_record_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."verification_record" DROP CONSTRAINT "verification_record_evidence_file_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."verification_record" DROP CONSTRAINT "verification_record_imported_fact_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."verification_record" DROP CONSTRAINT "verification_record_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "records"."verification_record" DROP CONSTRAINT "verification_record_verifier_user_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."conflict_resolution" DROP CONSTRAINT "conflict_resolution_actor_user_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."conflict_resolution" DROP CONSTRAINT "conflict_resolution_resulting_operation_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."conflict_resolution" DROP CONSTRAINT "conflict_resolution_sync_conflict_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."conflict_resolution" DROP CONSTRAINT "conflict_resolution_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."device_data_scope" DROP CONSTRAINT "device_data_scope_device_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."device_data_scope" DROP CONSTRAINT "device_data_scope_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."idempotency_record" DROP CONSTRAINT "idempotency_record_device_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."idempotency_record" DROP CONSTRAINT "idempotency_record_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."sync_conflict" DROP CONSTRAINT "sync_conflict_sync_operation_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."sync_conflict" DROP CONSTRAINT "sync_conflict_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."sync_cursor" DROP CONSTRAINT "sync_cursor_device_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."sync_cursor" DROP CONSTRAINT "sync_cursor_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."sync_operation" DROP CONSTRAINT "sync_operation_device_id_fkey";

-- DropForeignKey
ALTER TABLE "sync"."sync_operation" DROP CONSTRAINT "sync_operation_tenant_id_fkey";

-- AlterTable
ALTER TABLE "auth"."account" ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();

-- AlterTable
ALTER TABLE "auth"."session" ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();

-- AlterTable
ALTER TABLE "auth"."user" ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();

-- AlterTable
ALTER TABLE "auth"."verification" ALTER COLUMN "id" SET DEFAULT pg_catalog.gen_random_uuid();

-- AddForeignKey
ALTER TABLE "platform"."person" ADD CONSTRAINT "person_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."tenant_access" ADD CONSTRAINT "tenant_access_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."tenant_access" ADD CONSTRAINT "tenant_access_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform"."tenant_access" ADD CONSTRAINT "tenant_access_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "platform"."person"("person_id") ON DELETE SET NULL ON UPDATE CASCADE;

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
ALTER TABLE "finance"."collection_reference" ADD CONSTRAINT "collection_reference_equb_session_id_fkey" FOREIGN KEY ("equb_session_id") REFERENCES "equb"."session"("equb_session_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."workspace" ADD CONSTRAINT "workspace_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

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
ALTER TABLE "edir"."membership" ADD CONSTRAINT "membership_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "platform"."person"("person_id") ON DELETE RESTRICT ON UPDATE CASCADE;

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
ALTER TABLE "edir"."relationship" ADD CONSTRAINT "relationship_related_person_id_fkey" FOREIGN KEY ("related_person_id") REFERENCES "platform"."person"("person_id") ON DELETE RESTRICT ON UPDATE CASCADE;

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
ALTER TABLE "edir"."contribution_obligation" ADD CONSTRAINT "contribution_obligation_edir_membership_id_fkey" FOREIGN KEY ("edir_membership_id") REFERENCES "edir"."membership"("edir_membership_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."contribution_obligation" ADD CONSTRAINT "contribution_obligation_edir_rule_version_id_fkey" FOREIGN KEY ("edir_rule_version_id") REFERENCES "edir"."rule_version"("edir_rule_version_id") ON DELETE RESTRICT ON UPDATE CASCADE;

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
ALTER TABLE "edir"."office_holder_assignment" ADD CONSTRAINT "office_holder_assignment_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "platform"."person"("person_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."office_holder_assignment" ADD CONSTRAINT "office_holder_assignment_appointed_by_user_id_fkey" FOREIGN KEY ("appointed_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."death_event" ADD CONSTRAINT "death_event_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."death_event" ADD CONSTRAINT "death_event_edir_workspace_id_fkey" FOREIGN KEY ("edir_workspace_id") REFERENCES "edir"."workspace"("edir_workspace_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."death_event" ADD CONSTRAINT "death_event_subject_membership_id_fkey" FOREIGN KEY ("subject_membership_id") REFERENCES "edir"."membership"("edir_membership_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."death_event" ADD CONSTRAINT "death_event_subject_person_id_fkey" FOREIGN KEY ("subject_person_id") REFERENCES "platform"."person"("person_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."death_event" ADD CONSTRAINT "death_event_reported_by_user_id_fkey" FOREIGN KEY ("reported_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edir"."death_event" ADD CONSTRAINT "death_event_verified_by_user_id_fkey" FOREIGN KEY ("verified_by_user_id") REFERENCES "platform"."user_account"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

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
ALTER TABLE "equb"."cycle_participation" ADD CONSTRAINT "cycle_participation_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "platform"."person"("person_id") ON DELETE RESTRICT ON UPDATE CASCADE;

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
ALTER TABLE "equb"."session" ADD CONSTRAINT "session_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."session" ADD CONSTRAINT "session_equb_cycle_id_fkey" FOREIGN KEY ("equb_cycle_id") REFERENCES "equb"."cycle"("equb_cycle_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."attendance" ADD CONSTRAINT "attendance_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."attendance" ADD CONSTRAINT "attendance_equb_session_id_fkey" FOREIGN KEY ("equb_session_id") REFERENCES "equb"."session"("equb_session_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."attendance" ADD CONSTRAINT "attendance_cycle_participation_id_fkey" FOREIGN KEY ("cycle_participation_id") REFERENCES "equb"."cycle_participation"("cycle_participation_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."hospitality_contribution" ADD CONSTRAINT "hospitality_contribution_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."hospitality_contribution" ADD CONSTRAINT "hospitality_contribution_equb_session_id_fkey" FOREIGN KEY ("equb_session_id") REFERENCES "equb"."session"("equb_session_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."hospitality_contribution" ADD CONSTRAINT "hospitality_contribution_cycle_participation_id_fkey" FOREIGN KEY ("cycle_participation_id") REFERENCES "equb"."cycle_participation"("cycle_participation_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."selection_result" ADD CONSTRAINT "selection_result_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."selection_result" ADD CONSTRAINT "selection_result_equb_cycle_id_fkey" FOREIGN KEY ("equb_cycle_id") REFERENCES "equb"."cycle"("equb_cycle_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equb"."selection_result" ADD CONSTRAINT "selection_result_equb_session_id_fkey" FOREIGN KEY ("equb_session_id") REFERENCES "equb"."session"("equb_session_id") ON DELETE SET NULL ON UPDATE CASCADE;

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
ALTER TABLE "finance"."payment" ADD CONSTRAINT "payment_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "platform"."tenant"("tenant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance"."payment" ADD CONSTRAINT "payment_payer_person_id_fkey" FOREIGN KEY ("payer_person_id") REFERENCES "platform"."person"("person_id") ON DELETE SET NULL ON UPDATE CASCADE;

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
ALTER TABLE "comms"."recipient_snapshot" ADD CONSTRAINT "recipient_snapshot_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "platform"."person"("person_id") ON DELETE SET NULL ON UPDATE CASCADE;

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
ALTER TABLE "comms"."notification_preference" ADD CONSTRAINT "notification_preference_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "platform"."person"("person_id") ON DELETE SET NULL ON UPDATE CASCADE;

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
