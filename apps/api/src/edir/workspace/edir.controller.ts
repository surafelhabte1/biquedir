import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Patch,
  Param,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";
import { EdirWorkspaceService } from "./workspace.service.js";
import { EdirMembershipService } from "../membership/membership.service.js";
import { EdirFamilyService } from "../family/family.service.js";
import { EdirBylawService } from "../bylaws/bylaw.service.js";
import { EdirCustomSettingsService } from "../settings/custom-settings.service.js";
import { EdirContributionService } from "../contributions/contribution.service.js";
import { EdirGovernanceService } from "../governance/governance.service.js";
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
  @Post(":workspaceId/governance/committees")
  @Header("Cache-Control", "no-store")
  governanceCommittee(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Body() body: unknown) {
    return this.governance.createCommittee(fromNodeHeaders(req.headers), tenant, workspace, body);
  }
  @Post(":workspaceId/governance/office-holders")
  @Header("Cache-Control", "no-store")
  governanceOfficeHolder(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Body() body: unknown) {
    return this.governance.assignOfficeHolder(fromNodeHeaders(req.headers), tenant, workspace, body);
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
  @Post(":workspaceId/contribution-schedule")
  @Header("Cache-Control", "no-store")
  contributionSchedule(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Body() body: unknown) {
    return this.contributions.configure(fromNodeHeaders(req.headers), tenant, workspace, body);
  }
  @Post(":workspaceId/obligations")
  @Header("Cache-Control", "no-store")
  obligationCreate(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Body() body: unknown) {
    return this.contributions.createOneOff(fromNodeHeaders(req.headers), tenant, workspace, body);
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
  @Post(":workspaceId/custom-settings")
  @Header("Cache-Control", "no-store")
  customSettingsCreate(@Req() req: Request, @Param("tenantId") tenant: string, @Param("workspaceId") workspace: string, @Body() body: unknown) {
    return this.settings.create(fromNodeHeaders(req.headers), tenant, workspace, body);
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
  @Post(":workspaceId/rules")
  @Header("Cache-Control", "no-store")
  configure(
    @Req() req: Request,
    @Param("tenantId") tenant: string,
    @Param("workspaceId") workspace: string,
    @Body() body: unknown,
  ) {
    return this.workspaces.configure(
      fromNodeHeaders(req.headers),
      tenant,
      workspace,
      body,
    );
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
