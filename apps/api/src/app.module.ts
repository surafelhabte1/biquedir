import {
  Module,
  type MiddlewareConsumer,
  type NestModule,
} from "@nestjs/common";
import { WorkspaceResolutionController } from "./platform/identity-access/workspace-resolution.controller.js";
import { WorkspaceAnalyticsController } from "./platform/identity-access/workspace-analytics.controller.js";
import { SelectedContextController } from "./platform/identity-access/selected-context.controller.js";
import { PersonController } from "./platform/person/person.controller.js";
import { PersonJsonMiddleware } from "./platform/person/person-json.middleware.js";
import { EdirController } from "./edir/workspace/edir.controller.js";
import { EqubWorkspaceController } from "./equb/workspace/workspace.controller.js";
import { EqubSavingsController } from "./equb/savings/savings.controller.js";
import { EqubContributionReminderScheduler } from "./equb/savings/contribution-reminder.scheduler.js";
import {
  PlatformFilesController,
  PlatformMemberAvatarController,
} from "./platform/files/files.controller.js";
import { EqubPayoutSignatureController } from "./equb/payout/signatures.controller.js";
import { EqubPayoutController } from "./equb/payout/payout.controller.js";
import { MemberResolveController } from "./platform/members/member-resolve.controller.js";
import { EqubJsonMiddleware } from "./equb/workspace/equb-json.middleware.js";
import { PlatformWorkspaceManagementController } from "./platform/workspace-management/workspace-management.controller.js";
import { PlatformOverviewController } from "./platform/platform-overview.controller.js";
import { NotificationsController } from "./platform/notifications/notifications.controller.js";
import { PlatformNotificationsController } from "./platform/notifications/platform-notifications.controller.js";
import { PlatformNotificationTemplatesController } from "./platform/notifications/platform-notification-templates.controller.js";
import { PlatformSubscriptionPlanController } from "./platform/subscription-plans/subscription-plan.controller.js";
import { TenantSettingsController } from "./platform/tenant-settings/tenant-settings.controller.js";
import { RegistrationController } from "./platform/registration/registration.controller.js";
import { CredentialSetupController } from "./platform/credential-setup/credential-setup.controller.js";
import { MemberPortalController } from "./platform/member-portal/member-portal.controller.js";
import { EdirContributionScheduler } from "./edir/contributions/contribution-scheduler.service.js";
import { SmsDispatchScheduler } from "./comms/sms-dispatch.scheduler.js";
import { PushDispatchScheduler } from "./comms/push-dispatch.scheduler.js";
import { SubscriptionLapseScheduler } from "./platform/subscription-plans/subscription-lapse.scheduler.js";
import { AdminAuditController } from "./platform/audit/admin-audit.controller.js";
import { BylawController } from "./platform/bylaws/bylaw.controller.js";
import { PlatformBackupsController } from "./platform/backups/platform-backups.controller.js";
import { PlatformBackupScheduler } from "./platform/backups/platform-backup.scheduler.js";
import { RequestContextMiddleware } from "./bootstrap/request-context.js";
import {
  MaintenanceController,
  PublicMaintenanceController,
} from "./platform/maintenance/maintenance.controller.js";
import { MaintenanceScheduler } from "./platform/maintenance/maintenance-scheduler.service.js";
import { PlatformSupportAccessController, WorkspaceSupportAccessController } from "./platform/support-access/support-access.controller.js";
import { ProfilePhotoController } from "./platform/profile-photos/profile-photo.controller.js";

@Module({
  controllers: [
    WorkspaceResolutionController,
    WorkspaceAnalyticsController,
    SelectedContextController,
    PersonController,
    EdirController,
    EqubWorkspaceController,
    EqubSavingsController,
    EqubPayoutSignatureController,
    EqubPayoutController,
    MemberResolveController,
    PlatformFilesController,
    PlatformMemberAvatarController,
    PlatformWorkspaceManagementController,
    PlatformOverviewController,
    NotificationsController,
    PlatformNotificationsController,
    PlatformNotificationTemplatesController,
    PlatformSubscriptionPlanController,
    TenantSettingsController,
    RegistrationController,
    CredentialSetupController,
    MemberPortalController,
    AdminAuditController,
    BylawController,
    PlatformBackupsController,
    MaintenanceController,
    PublicMaintenanceController,
    PlatformSupportAccessController,
    WorkspaceSupportAccessController,
    ProfilePhotoController,
  ],
  providers: [
    EdirContributionScheduler,
    EqubContributionReminderScheduler,
    SmsDispatchScheduler,
    PushDispatchScheduler,
    SubscriptionLapseScheduler,
    MaintenanceScheduler,
    PlatformBackupScheduler,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestContextMiddleware).forRoutes("*");
    consumer
      .apply(PersonJsonMiddleware)
      .forRoutes(PersonController, EdirController, TenantSettingsController);
    consumer
      .apply(EqubJsonMiddleware)
      .forRoutes(EqubWorkspaceController, EqubSavingsController);
  }
}
