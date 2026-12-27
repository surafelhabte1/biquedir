import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Patch,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";
import { EdirWorkspaceService } from "./workspace.service.js";
import { EdirMembershipService } from "../membership/membership.service.js";
import { EdirFamilyService } from "../family/family.service.js";
import { EdirBylawService } from "../bylaws/bylaw.service.js";
import { EdirCustomSettingsService } from "../settings/custom-settings.service.js";
import { EdirContributionService } from "../contributions/contribution.service.js";
import { EdirGovernanceService } from "../governance/governance.service.js";
import { EdirBenefitService } from "../benefits/benefit.service.js";
import { EdirFinancialRegisterService } from "../finance/financial-register.service.js";
import { EdirFinancialAmountSettingsService } from "../settings/financial-amount-settings.service.js";
import {
  MAX_MEMBER_AVATAR_BYTES,
} from "../../platform/files/member-avatar.js";
import type { UploadedFilePart } from "../../platform/files/files.service.js";
type Request = { headers: IncomingHttpHeaders };
@Controller("api/edir/tenants/:tenantId/workspaces")
export class EdirController {
  private readonly workspaces = new EdirWorkspaceService();
  private readonly members = new EdirMembershipService();
  private readonly family = new EdirFamilyService();
  private readonly bylaws = new EdirBylawService();
  private readonly settings = new EdirCustomSettingsService();
  private readonly contributions = new EdirContributionService();
  private readonly governance = new EdirGovernanceService();
  private readonly benefits = new EdirBenefitService();
  private readonly financialRegister = new EdirFinancialRegisterService();
  private readonly financialAmountSettings = new EdirFinancialAmountSettingsService();
  @Patch(":workspaceId/name")
  @Header("Cache-Control", "no-store")
  renameWorkspace(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Body() body: unknown) {
    return this.workspaces.renameWorkspace(fromNodeHeaders(req.headers), tenant, workspace, body);
  }
  @Get(":workspaceId/financial-amount-settings")
  @Header("Cache-Control", "no-store")
  financialAmountSettingsGet(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string) {
    return this.financialAmountSettings.get(fromNodeHeaders(req.headers), tenant, workspace);
  }
  @Get(":workspaceId/amount-setup-status")
  @Header("Cache-Control", "no-store")
  amountSetupStatus(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string) {
    return this.financialAmountSettings.setupStatus(fromNodeHeaders(req.headers), tenant, workspace);
  }
  @Patch(":workspaceId/financial-amount-settings")
  @Header("Cache-Control", "no-store")
  financialAmountSettingsSave(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Body() body: unknown) {
    return this.financialAmountSettings.save(fromNodeHeaders(req.headers), tenant, workspace, body);
  }
  @Delete(":workspaceId/financial-amount-settings/custom/:group/:customId")
  @Header("Cache-Control", "no-store")
  financialAmountCustomTypeDelete(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("group") group: string, @Param("customId") customId: string) {
    return this.financialAmountSettings.deleteCustom(fromNodeHeaders(req.headers), tenant, workspace, group, customId);
  }
  @Get(":workspaceId/dashboard")
  @Header("Cache-Control", "no-store")
  dashboard(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string) {
    return this.workspaces.dashboard(fromNodeHeaders(req.headers), tenant, workspace);
  }
  @Get(":workspaceId/benefit-members")
  @Header("Cache-Control", "no-store")
  benefitMembers(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Query() query: unknown) {
    return this.benefits.searchMembers(fromNodeHeaders(req.headers), tenant, workspace, query);
  }
  @Get(":workspaceId/audit-events")
  @Header("Cache-Control", "no-store")
  auditEvents(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string) {
    return this.workspaces.auditEvents(fromNodeHeaders(req.headers), tenant, workspace);
  }
  @Get(":workspaceId/benefits")
  @Header("Cache-Control", "no-store")
  benefitsList(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string) {
    return this.benefits.list(fromNodeHeaders(req.headers), tenant, workspace);
  }
  @Post(":workspaceId/death-events")
  @Header("Cache-Control", "no-store")
  reportDeathEvent(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Body() body: unknown) {
    return this.benefits.report(fromNodeHeaders(req.headers), tenant, workspace, body);
  }
  @Delete(":workspaceId/death-events/:eventId")
  @Header("Cache-Control", "no-store")
  removeOrCancelDeathReport(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("eventId") eventId: string, @Body() body: unknown) {
    return this.benefits.removeOrCancelReport(fromNodeHeaders(req.headers), tenant, workspace, eventId, body);
  }
  @Post(":workspaceId/death-events/:eventId/support")
  @Header("Cache-Control", "no-store")
  deathEventSupport(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("eventId") eventId: string, @Body() body: unknown) {
    return this.benefits.support(fromNodeHeaders(req.headers), tenant, workspace, eventId, body);
  }
  @Post(":workspaceId/death-events/:eventId/assistance")
  @Header("Cache-Control", "no-store")
  deathEventAssistance(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("eventId") eventId: string, @Body() body: unknown) {
    return this.benefits.assignAssistance(fromNodeHeaders(req.headers), tenant, workspace, eventId, body);
  }
  @Patch(":workspaceId/death-events/assistance/:assignmentId")
  @Header("Cache-Control", "no-store")
  updateDeathEventAssistance(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("assignmentId") assignmentId: string, @Body() body: unknown) {
    return this.benefits.updateAssistance(fromNodeHeaders(req.headers), tenant, workspace, assignmentId, body);
  }
  @Delete(":workspaceId/death-events/assistance/:assignmentId")
  @Header("Cache-Control", "no-store")
  removeDeathEventAssistance(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("assignmentId") assignmentId: string) {
    return this.benefits.removeAssistance(fromNodeHeaders(req.headers), tenant, workspace, assignmentId);
  }
  @Patch(":workspaceId/death-events/:eventId/review")
  @Header("Cache-Control", "no-store")
  reviewDeathReport(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("eventId") eventId: string, @Body() body: unknown) {
    return this.benefits.reviewDeathReport(fromNodeHeaders(req.headers), tenant, workspace, eventId, body);
  }
  @Patch(":workspaceId/benefit-cases/:caseId/decision")
  @Header("Cache-Control", "no-store")
  benefitDecision(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("caseId") caseId: string, @Body() body: unknown) {
    return this.benefits.decide(fromNodeHeaders(req.headers), tenant, workspace, caseId, body);
  }
  @Post(":workspaceId/benefit-cases/:caseId/fulfillments")
  @Header("Cache-Control", "no-store")
  benefitFulfillment(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("caseId") caseId: string, @Body() body: unknown) {
    return this.benefits.fulfill(fromNodeHeaders(req.headers), tenant, workspace, caseId, body);
  }
  @Get(":workspaceId/meetings")
  @Header("Cache-Control", "no-store")
  meetings(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string) {
    return this.governance.meetings(fromNodeHeaders(req.headers), tenant, workspace);
  }
  @Post(":workspaceId/meetings")
  @Header("Cache-Control", "no-store")
  scheduleMeeting(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Body() body: unknown) {
    return this.governance.schedule(fromNodeHeaders(req.headers), tenant, workspace, body);
  }
  @Patch(":workspaceId/meetings/:meetingId/close")
  @Header("Cache-Control", "no-store")
  closeMeeting(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("meetingId") meetingId: string) {
    return this.governance.closeMeeting(fromNodeHeaders(req.headers), tenant, workspace, meetingId);
  }
  @Patch(":workspaceId/meetings/:meetingId/cancel")
  @Header("Cache-Control", "no-store")
  cancelMeeting(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("meetingId") meetingId: string) {
    return this.governance.cancelMeeting(fromNodeHeaders(req.headers), tenant, workspace, meetingId);
  }
  @Post(":workspaceId/meetings/:meetingId/members")
  @Header("Cache-Control", "no-store")
  addMeetingMembers(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("meetingId") meetingId: string, @Body() body: unknown) {
    return this.governance.addMeetingMembers(fromNodeHeaders(req.headers), tenant, workspace, meetingId, body);
  }
  @Patch(":workspaceId/meetings/:meetingId/members")
  @Header("Cache-Control", "no-store")
  updateMeetingMembers(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("meetingId") meetingId: string, @Body() body: unknown) {
    return this.governance.updateMeetingMembers(fromNodeHeaders(req.headers), tenant, workspace, meetingId, body);
  }
  @Post(":workspaceId/meetings/:meetingId/attendance")
  @Header("Cache-Control", "no-store")
  meetingAttendance(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("meetingId") meetingId: string, @Body() body: unknown) {
    return this.governance.recordAttendance(fromNodeHeaders(req.headers), tenant, workspace, meetingId, body);
  }
  @Get(":workspaceId/governance")
  @Header("Cache-Control", "no-store")
  governanceList(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string) {
    return this.governance.governance(fromNodeHeaders(req.headers), tenant, workspace);
  }
  @Post(":workspaceId/governance/decisions")
  @Header("Cache-Control", "no-store")
  governanceDecision(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Body() body: unknown) {
    return this.governance.createDecision(fromNodeHeaders(req.headers), tenant, workspace, body);
  }
  @Delete(":workspaceId/governance/decisions/:decisionId")
  @Header("Cache-Control", "no-store")
  deleteGovernanceDecision(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("decisionId") decisionId: string) {
    return this.governance.deleteDecision(fromNodeHeaders(req.headers), tenant, workspace, decisionId);
  }
  @Post(":workspaceId/governance/committees")
  @Header("Cache-Control", "no-store")
  governanceCommittee(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Body() body: unknown) {
    return this.governance.createCommittee(fromNodeHeaders(req.headers), tenant, workspace, body);
  }
  @Patch(":workspaceId/governance/committees/:committeeId")
  @Header("Cache-Control", "no-store")
  updateGovernanceCommittee(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("committeeId") committeeId: string, @Body() body: unknown) {
    return this.governance.updateCommittee(fromNodeHeaders(req.headers), tenant, workspace, committeeId, body);
  }
  @Get(":workspaceId/governance/committees/:committeeId")
  @Header("Cache-Control", "no-store")
  governanceCommitteeDetails(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("committeeId") committeeId: string) {
    return this.governance.committeeDetails(fromNodeHeaders(req.headers), tenant, workspace, committeeId);
  }
  @Patch(":workspaceId/governance/committees/:committeeId/members")
  @Header("Cache-Control", "no-store")
  updateGovernanceCommitteeMembers(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("committeeId") committeeId: string, @Body() body: unknown) {
    return this.governance.updateCommitteeMembers(fromNodeHeaders(req.headers), tenant, workspace, committeeId, body);
  }
  @Delete(":workspaceId/governance/committees/:committeeId")
  @Header("Cache-Control", "no-store")
  deleteGovernanceCommittee(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("committeeId") committeeId: string) {
    return this.governance.deleteCommittee(fromNodeHeaders(req.headers), tenant, workspace, committeeId);
  }
  @Post(":workspaceId/governance/office-holders")
  @Header("Cache-Control", "no-store")
  governanceOfficeHolder(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Body() body: unknown) {
    return this.governance.assignOfficeHolder(fromNodeHeaders(req.headers), tenant, workspace, body);
  }
  @Patch(":workspaceId/governance/office-holders/:assignmentId")
  @Header("Cache-Control", "no-store")
  updateGovernanceOfficeHolder(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("assignmentId") assignmentId: string, @Body() body: unknown) {
    return this.governance.updateOfficeHolder(fromNodeHeaders(req.headers), tenant, workspace, assignmentId, body);
  }
  @Patch(":workspaceId/governance/office-holders/:assignmentId/end")
  @Header("Cache-Control", "no-store")
  governanceEndOfficeHolder(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("assignmentId") assignmentId: string, @Body() body: unknown) {
    return this.governance.endOfficeHolder(fromNodeHeaders(req.headers), tenant, workspace, assignmentId, body);
  }
  @Get(":workspaceId/contributions")
  @Header("Cache-Control", "no-store")
  contributionList(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string) {
    return this.contributions.list(fromNodeHeaders(req.headers), tenant, workspace);
  }
  @Get(":workspaceId/financial-register/:direction")
  @Header("Cache-Control", "no-store")
  financialRegisterList(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("direction") direction: string) {
    if (direction !== "income" && direction !== "expenses") throw new BadRequestException();
    return this.financialRegister.list(fromNodeHeaders(req.headers), tenant, workspace, direction === "income" ? "INCOME" : "EXPENSE");
  }
  @Post(":workspaceId/financial-register")
  @Header("Cache-Control", "no-store")
  financialRegisterCreate(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Body() body: unknown) {
    return this.financialRegister.create(fromNodeHeaders(req.headers), tenant, workspace, body);
  }
  @Patch(":workspaceId/financial-register/:entryId")
  @Header("Cache-Control", "no-store")
  financialRegisterUpdate(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Param("entryId", new ParseUUIDPipe()) entryId: string,
    @Body() body: unknown,
  ) {
    return this.financialRegister.update(
      fromNodeHeaders(req.headers),
      tenant,
      workspace,
      entryId,
      body,
    );
  }
  @Delete(":workspaceId/financial-register/:entryId")
  @Header("Cache-Control", "no-store")
  financialRegisterDelete(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Param("entryId", new ParseUUIDPipe()) entryId: string,
  ) {
    return this.financialRegister.remove(
      fromNodeHeaders(req.headers),
      tenant,
      workspace,
      entryId,
    );
  }
  @Post(":workspaceId/contribution-schedule")
  @Header("Cache-Control", "no-store")
  contributionSchedule(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Body() body: unknown) {
    return this.contributions.configure(fromNodeHeaders(req.headers), tenant, workspace, body);
  }
  @Post(":workspaceId/contributions/generate-next")
  @Header("Cache-Control", "no-store")
  contributionGenerateNext(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string) {
    return this.contributions.generateNext(fromNodeHeaders(req.headers), tenant, workspace);
  }
  @Post(":workspaceId/contributions/advance-payments")
  @Header("Cache-Control", "no-store")
  contributionAdvancePayment(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Body() body: unknown) {
    return this.contributions.collectNextContribution(fromNodeHeaders(req.headers), tenant, workspace, body);
  }
  @Post(":workspaceId/obligations")
  @Header("Cache-Control", "no-store")
  obligationCreate(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Body() body: unknown) {
    return this.contributions.createOneOff(fromNodeHeaders(req.headers), tenant, workspace, body);
  }
  @Post(":workspaceId/obligation-batches/:batchId/members")
  @Header("Cache-Control", "no-store")
  obligationBatchAddMembers(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("batchId") batchId: string, @Body() body: unknown) {
    return this.contributions.addOneOffMembers(fromNodeHeaders(req.headers), tenant, workspace, batchId, body);
  }
  @Patch(":workspaceId/obligation-batches/:batchId")
  @Header("Cache-Control", "no-store")
  obligationBatchUpdate(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("batchId") batchId: string, @Body() body: unknown) {
    return this.contributions.updateOneOffBatch(fromNodeHeaders(req.headers), tenant, workspace, batchId, body);
  }
  @Delete(":workspaceId/obligation-batches/:batchId")
  @Header("Cache-Control", "no-store")
  obligationBatchCancel(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("batchId") batchId: string) {
    return this.contributions.cancelPenaltyBatch(fromNodeHeaders(req.headers), tenant, workspace, batchId);
  }
  @Delete(":workspaceId/obligations/:obligationId")
  @Header("Cache-Control", "no-store")
  obligationRemoveMember(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("obligationId") obligationId: string) {
    return this.contributions.removeOneOffMember(fromNodeHeaders(req.headers), tenant, workspace, obligationId);
  }
  @Post(":workspaceId/contributions/payments")
  @Header("Cache-Control", "no-store")
  contributionPayment(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Body() body: unknown) {
    return this.contributions.recordPayment(fromNodeHeaders(req.headers), tenant, workspace, body);
  }
  @Patch(":workspaceId/payment-requests/:requestId")
  @Header("Cache-Control", "no-store")
  contributionPaymentRequestReview(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("requestId") requestId: string, @Body() body: unknown) {
    return this.contributions.reviewPaymentRequest(fromNodeHeaders(req.headers), tenant, workspace, requestId, body);
  }
  @Get(":workspaceId/custom-settings")
  @Header("Cache-Control", "no-store")
  customSettingsList(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string) {
    return this.settings.list(fromNodeHeaders(req.headers), tenant, workspace);
  }
  @Get(":workspaceId/custom-settings/:settingId/versions")
  @Header("Cache-Control", "no-store")
  customSettingVersions(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("settingId") settingId: string) {
    return this.settings.history(fromNodeHeaders(req.headers), tenant, workspace, settingId);
  }
  @Post(":workspaceId/custom-settings")
  @Header("Cache-Control", "no-store")
  customSettingsCreate(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Body() body: unknown) {
    return this.settings.create(fromNodeHeaders(req.headers), tenant, workspace, body);
  }
  @Post(":workspaceId/custom-settings/import")
  @Header("Cache-Control", "no-store")
  customSettingsImport(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Body() body: unknown) {
    return this.settings.import(fromNodeHeaders(req.headers), tenant, workspace, body);
  }
  @Patch(":workspaceId/custom-settings/:settingId")
  @Header("Cache-Control", "no-store")
  customSettingsUpdate(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("settingId") settingId: string, @Body() body: unknown) {
    return this.settings.update(fromNodeHeaders(req.headers), tenant, workspace, settingId, body);
  }
  @Delete(":workspaceId/custom-settings/:settingId")
  @Header("Cache-Control", "no-store")
  customSettingsDelete(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Param("settingId") settingId: string, @Body() body: unknown) {
    return this.settings.delete(fromNodeHeaders(req.headers), tenant, workspace, settingId, body);
  }
  @Get(":workspaceId/bylaws")
  @Header("Cache-Control", "no-store")
  bylawList(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Query() query: unknown,
  ) {
    return this.bylaws.list(
      fromNodeHeaders(req.headers),
      tenant,
      workspace,
      query,
    );
  }
  @Get(":workspaceId/bylaws/:bylawId")
  @Header("Cache-Control", "no-store")
  bylawDetail(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Param("bylawId") id: string,
  ) {
    return this.bylaws.retrieve(
      fromNodeHeaders(req.headers),
      tenant,
      workspace,
      id,
    );
  }
  @Post(":workspaceId/bylaws")
  @Header("Cache-Control", "no-store")
  bylawCreate(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Body() body: unknown,
  ) {
    return this.bylaws.create(
      fromNodeHeaders(req.headers),
      tenant,
      workspace,
      body,
    );
  }
  @Post(":workspaceId/bylaws/:bylawId/draft")
  @Header("Cache-Control", "no-store")
  bylawDraft(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Param("bylawId") id: string,
    @Body() body: unknown,
  ) {
    return this.bylaws.updateDraft(
      fromNodeHeaders(req.headers),
      tenant,
      workspace,
      id,
      body,
    );
  }
  @Post(":workspaceId/bylaws/:bylawId/adopt")
  @Header("Cache-Control", "no-store")
  bylawAdopt(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Param("bylawId") id: string,
    @Body() body: unknown,
  ) {
    return this.bylaws.adopt(
      fromNodeHeaders(req.headers),
      tenant,
      workspace,
      id,
      body,
    );
  }
  @Get("available-actions")
  @Header("Cache-Control", "no-store")
  availableActions(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Query() query: unknown,
  ) {
    return this.workspaces.availableActions(
      fromNodeHeaders(req.headers),
      tenant,
      query,
    );
  }
  @Get()
  @Header("Cache-Control", "no-store")
  list(@Req() req: Request, @Param("tenantId") tenant: string) {
    return this.workspaces.list(fromNodeHeaders(req.headers), tenant);
  }
  @Post()
  @Header("Cache-Control", "no-store")
  create(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Body() body: unknown,
  ) {
    return this.workspaces.create(fromNodeHeaders(req.headers), tenant, body);
  }
  @Get(":workspaceId/memberships")
  @Header("Cache-Control", "no-store")
  memberships(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Query() query: unknown,
  ) {
    return this.members.list(
      fromNodeHeaders(req.headers),
      tenant,
      workspace,
      query,
    );
  }
  @Get(":workspaceId/memberships/:membershipId")
  @Header("Cache-Control", "no-store")
  membership(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Param("membershipId") membership: string,
  ) {
    return this.members.retrieve(
      fromNodeHeaders(req.headers),
      tenant,
      workspace,
      membership,
    );
  }
  @Get(":workspaceId/memberships/:membershipId/edit")
  @Header("Cache-Control", "no-store")
  membershipForUpdate(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Param("membershipId") membership: string,
  ) {
    return this.members.retrieveForUpdate(
      fromNodeHeaders(req.headers), tenant, workspace, membership,
    );
  }
  @Post(":workspaceId/memberships/:membershipId/avatar")
  @Header("Cache-Control", "no-store")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: MAX_MEMBER_AVATAR_BYTES },
    }),
  )
  uploadMemberAvatar(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Param("membershipId") membership: string,
    @UploadedFile() file: UploadedFilePart | undefined,
  ) {
    return this.members.uploadAvatar(
      fromNodeHeaders(req.headers),
      tenant,
      workspace,
      membership,
      file,
    );
  }
  @Post(":workspaceId/memberships/:membershipId/household-head/avatar")
  @Header("Cache-Control", "no-store")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: MAX_MEMBER_AVATAR_BYTES },
    }),
  )
  uploadHouseholdHeadAvatar(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Param("membershipId") membership: string,
    @UploadedFile() file: UploadedFilePart | undefined,
  ) {
    return this.members.uploadHouseholdHeadAvatar(
      fromNodeHeaders(req.headers),
      tenant,
      workspace,
      membership,
      file,
    );
  }
  @Post(":workspaceId/memberships")
  @Header("Cache-Control", "no-store")
  register(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Body() body: unknown,
  ) {
    return this.members.create(
      fromNodeHeaders(req.headers),
      tenant,
      workspace,
      body,
    );
  }
  @Post(":workspaceId/memberships/import")
  @Header("Cache-Control", "no-store")
  importHouseholds(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Body() body: unknown,
  ) {
    return this.members.importHouseholds(fromNodeHeaders(req.headers), tenant, workspace, body);
  }
  @Patch(":workspaceId/memberships/:membershipId")
  @Header("Cache-Control", "no-store")
  updateMember(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Param("membershipId") membership: string,
    @Body() body: unknown,
  ) {
    return this.members.update(
      fromNodeHeaders(req.headers),
      tenant,
      workspace,
      membership,
      body,
    );
  }
  @Post(":workspaceId/memberships/:membershipId/phone-availability")
  @Header("Cache-Control", "no-store")
  checkMemberPhoneAvailability(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Param("membershipId") membership: string,
    @Body() body: unknown,
  ) {
    return this.members.checkPhoneAvailability(
      fromNodeHeaders(req.headers),
      tenant,
      workspace,
      membership,
      body,
    );
  }
  @Patch(":workspaceId/memberships/:membershipId/household-head/status")
  @Header("Cache-Control", "no-store")
  householdHeadLifeStatus(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Param("membershipId") membership: string,
    @Body() body: unknown,
  ) {
    return this.members.updateHouseholdHeadLifeStatus(
      fromNodeHeaders(req.headers), tenant, workspace, membership, body,
    );
  }
  @Post(":workspaceId/memberships/:membershipId/household-head/successor")
  @Header("Cache-Control", "no-store")
  assignHouseholdHeadSuccessor(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Param("membershipId") membership: string,
    @Body() body: unknown,
  ) {
    return this.family.assignHouseholdHeadSuccessor(
      fromNodeHeaders(req.headers), tenant, workspace, membership, body,
    );
  }
  @Patch(":workspaceId/memberships/:membershipId/household-head/successor/phone")
  @Header("Cache-Control", "no-store")
  updateHouseholdSuccessorPhone(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Param("membershipId") membership: string,
    @Body() body: unknown,
  ) {
    return this.family.updateHouseholdSuccessorPhone(
      fromNodeHeaders(req.headers), tenant, workspace, membership, body,
    );
  }
  @Delete(":workspaceId/memberships/:membershipId")
  @Header("Cache-Control", "no-store")
  deactivateMember(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Param("membershipId") membership: string,
  ) {
    return this.members.deactivate(
      fromNodeHeaders(req.headers),
      tenant,
      workspace,
      membership,
    );
  }
  @Delete(":workspaceId/memberships/:membershipId/permanent")
  @Header("Cache-Control", "no-store")
  deleteMember(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Param("membershipId") membership: string,
  ) {
    return this.members.remove(
      fromNodeHeaders(req.headers),
      tenant,
      workspace,
      membership,
    );
  }
  @Post(":workspaceId/memberships/:membershipId/activate")
  @Header("Cache-Control", "no-store")
  activateMember(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Param("membershipId") membership: string,
  ) {
    return this.members.activate(
      fromNodeHeaders(req.headers),
      tenant,
      workspace,
      membership,
    );
  }
  @Get(":workspaceId/memberships/:membershipId/family")
  @Header("Cache-Control", "no-store")
  familyList(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Param("membershipId") membership: string,
    @Query() query: unknown,
  ) {
    return this.family.list(
      fromNodeHeaders(req.headers),
      tenant,
      workspace,
      membership,
      query,
    );
  }
  @Get(":workspaceId/memberships/:membershipId/family-requests")
  @Header("Cache-Control", "no-store")
  familyRequestList(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Param("membershipId") membership: string,
  ) {
    return this.family.listRequests(fromNodeHeaders(req.headers), tenant, workspace, membership);
  }
  @Patch(":workspaceId/memberships/:membershipId/family-requests/:requestId")
  @Header("Cache-Control", "no-store")
  familyRequestDecision(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Param("membershipId") membership: string,
    @Param("requestId") requestId: string,
    @Body() body: unknown,
  ) {
    return this.family.decideRequest(fromNodeHeaders(req.headers), tenant, workspace, membership, requestId, body);
  }
  @Get(":workspaceId/memberships/:membershipId/family/:relationshipId")
  @Header("Cache-Control", "no-store")
  familyDetail(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Param("membershipId") membership: string,
    @Param("relationshipId") relationship: string,
  ) {
    return this.family.retrieve(
      fromNodeHeaders(req.headers),
      tenant,
      workspace,
      membership,
      relationship,
    );
  }
  @Post(":workspaceId/memberships/:membershipId/family")
  @Header("Cache-Control", "no-store")
  familyCreate(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Param("membershipId") membership: string,
    @Body() body: unknown,
  ) {
    return this.family.create(
      fromNodeHeaders(req.headers),
      tenant,
      workspace,
      membership,
      body,
    );
  }
  @Patch(":workspaceId/memberships/:membershipId/family/:relationshipId")
  @Header("Cache-Control", "no-store")
  familyUpdate(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Param("membershipId") membership: string,
    @Param("relationshipId") relationship: string,
    @Body() body: unknown,
  ) {
    return this.family.update(
      fromNodeHeaders(req.headers),
      tenant,
      workspace,
      membership,
      relationship,
      body,
    );
  }
  @Patch(":workspaceId/memberships/:membershipId/family/:relationshipId/status")
  @Header("Cache-Control", "no-store")
  familyStatus(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Param("membershipId") membership: string,
    @Param("relationshipId") relationship: string,
    @Body() body: unknown,
  ) {
    return this.family.changeStatus(
      fromNodeHeaders(req.headers), tenant, workspace, membership, relationship, body,
    );
  }
  @Post(":workspaceId/memberships/:membershipId/family/:relationshipId/remove")
  @Header("Cache-Control", "no-store")
  familyRemove(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Param("membershipId") membership: string,
    @Param("relationshipId") relationship: string,
    @Body() body: unknown,
  ) {
    return this.family.remove(
      fromNodeHeaders(req.headers),
      tenant,
      workspace,
      membership,
      relationship,
      body,
    );
  }
  @Post(":workspaceId/memberships/:membershipId/family/:relationshipId/end")
  @Header("Cache-Control", "no-store")
  familyEnd(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Param("membershipId") membership: string,
    @Param("relationshipId") relationship: string,
    @Body() body: unknown,
  ) {
    return this.family.end(
      fromNodeHeaders(req.headers),
      tenant,
      workspace,
      membership,
      relationship,
      body,
    );
  }
}
