import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  Sse,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders, ServerResponse } from "node:http";
import { createReadStream } from "node:fs";
import { EqubWorkspaceService } from "./workspace.service.js";
import { drawEventFrom, drawStream, emitDrawEvent } from "./draw-events.js";
import { MAX_MEMBER_AVATAR_BYTES } from "../../platform/files/member-avatar.js";
import type { UploadedFilePart } from "../../platform/files/files.service.js";
type Request = { headers: IncomingHttpHeaders };
@Controller("api/equb/tenants/:tenantId/workspaces")
export class EqubWorkspaceController {
  private readonly service = new EqubWorkspaceService();
  @Get()
  @Header("Cache-Control", "no-store")
  list(@Req() r: Request, @Param("tenantId") t: string, @Query() q: unknown) {
    return this.service.list(fromNodeHeaders(r.headers), t, q);
  }
  @Post()
  @Header("Cache-Control", "no-store")
  create(@Req() r: Request, @Param("tenantId") t: string, @Body() b: unknown) {
    return this.service.create(fromNodeHeaders(r.headers), t, b);
  }
  @Get(":workspaceId")
  @Header("Cache-Control", "no-store")
  read(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
  ) {
    return this.service.read(fromNodeHeaders(r.headers), t, w);
  }
  @Get(":workspaceId/audit-events")
  @Header("Cache-Control", "no-store")
  auditEvents(@Req() r: Request, @Param("tenantId") t: string, @Param("workspaceId") w: string) {
    return this.service.auditEvents(fromNodeHeaders(r.headers), t, w);
  }
  @Get(":workspaceId/dashboard")
  @Header("Cache-Control", "no-store")
  dashboard(@Req() r: Request, @Param("tenantId") t: string, @Param("workspaceId") w: string) {
    return this.service.dashboard(fromNodeHeaders(r.headers), t, w);
  }
  @Get(":workspaceId/templates")
  @Header("Cache-Control", "no-store")
  templates(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Query() q: unknown,
  ) {
    return this.service.templates(fromNodeHeaders(r.headers), t, w, q);
  }
  @Post(":workspaceId/templates")
  @Header("Cache-Control", "no-store")
  template(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Body() b: unknown,
  ) {
    return this.service.createTemplate(fromNodeHeaders(r.headers), t, w, b);
  }
  @Get(":workspaceId/current-cycle")
  @Header("Cache-Control", "no-store")
  currentCycle(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
  ) {
    return this.service.currentCycle(fromNodeHeaders(r.headers), t, w);
  }
  @Get(":workspaceId/cycle-requests")
  @Header("Cache-Control", "no-store")
  cycleRequests(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
  ) {
    return this.service.cycleRequests(fromNodeHeaders(r.headers), t, w);
  }
  @Post(":workspaceId/cycle-requests")
  @Header("Cache-Control", "no-store")
  requestNewCycle(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
  ) {
    return this.service.requestNewCycle(fromNodeHeaders(r.headers), t, w);
  }
  @Post(":workspaceId/cycle-requests/:requestId/cancel")
  @Header("Cache-Control", "no-store")
  cancelCycleRequest(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("requestId") requestId: string,
  ) {
    return this.service.cancelCycleRequest(
      fromNodeHeaders(r.headers),
      t,
      w,
      requestId,
    );
  }
  /** Cycle numbers (1, 2, 3, ...) for short page URLs. */
  @Get(":workspaceId/cycle-numbers")
  @Header("Cache-Control", "no-store")
  cycleNumbers(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
  ) {
    return this.service.cycleNumbers(fromNodeHeaders(r.headers), t, w);
  }
  @Get(":workspaceId/cycles")
  @Header("Cache-Control", "no-store")
  cycles(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Query() q: unknown,
  ) {
    return this.service.cycles(fromNodeHeaders(r.headers), t, w, q);
  }
  @Post(":workspaceId/cycles")
  @Header("Cache-Control", "no-store")
  createCycle(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Body() b: unknown,
  ) {
    return this.service.createCycle(fromNodeHeaders(r.headers), t, w, b);
  }
  @Get(":workspaceId/cycles/:cycleId")
  @Header("Cache-Control", "no-store")
  cycle(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
  ) {
    return this.service.readCycle(fromNodeHeaders(r.headers), t, w, c);
  }
  @Get(":workspaceId/cycles/:cycleId/overview")
  @Header("Cache-Control", "no-store")
  cycleOverview(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
  ) {
    return this.service.cycleOverview(fromNodeHeaders(r.headers), t, w, c);
  }
  @Post(":workspaceId/cycles/:cycleId/configuration")
  @Header("Cache-Control", "no-store")
  configure(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Body() b: unknown,
  ) {
    return this.service.configure(fromNodeHeaders(r.headers), t, w, c, b);
  }
  @Get(":workspaceId/officer-roles")
  @Header("Cache-Control", "no-store")
  assignedOfficerRoles(@Req() r: Request, @Param("tenantId") t: string, @Param("workspaceId") w: string) {
    return this.service.assignedOfficerRoles(fromNodeHeaders(r.headers), t, w);
  }
  @Get(":workspaceId/cycles/:cycleId/participants")
  @Header("Cache-Control", "no-store")
  participants(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Query() q: unknown,
  ) {
    return this.service.participants(fromNodeHeaders(r.headers), t, w, c, q);
  }
  @Get(":workspaceId/cycles/:cycleId/participants/next-cycle")
  @Header("Cache-Control", "no-store")
  nextCycleParticipants(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Query() q: unknown,
  ) {
    return this.service.nextCycleParticipants(fromNodeHeaders(r.headers), t, w, c, q);
  }
  @Get(":workspaceId/cycles/:cycleId/participants/:participationId")
  @Header("Cache-Control", "no-store")
  participant(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("participationId") p: string,
  ) {
    return this.service.participants(
      fromNodeHeaders(r.headers),
      t,
      w,
      c,
      {},
      p,
    );
  }
  @Get(":workspaceId/cycles/:cycleId/contributions/activity")
  @Header("Cache-Control", "no-store")
  cycleContributionActivity(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
  ) {
    return this.service.getCycleContributionActivity(fromNodeHeaders(r.headers), t, w, c);
  }
  @Put(":workspaceId/cycles/:cycleId/contributions/settings")
  @Header("Cache-Control", "no-store")
  updateContributionSettings(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Body() b: unknown,
  ) {
    return this.service.updateContributionSettings(fromNodeHeaders(r.headers), t, w, c, b);
  }
  @Get(":workspaceId/cycles/:cycleId/participants/:participationId/contributions")
  @Header("Cache-Control", "no-store")
  participantContributions(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("participationId") p: string,
  ) {
    return this.service.participantContributionHistory(fromNodeHeaders(r.headers), t, w, c, p);
  }
  @Put(":workspaceId/cycles/:cycleId/participants/:participationId/position")
  @Header("Cache-Control", "no-store")
  updateParticipantPosition(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("participationId") p: string,
    @Body() b: unknown,
  ) {
    return this.service.updateParticipantPosition(fromNodeHeaders(r.headers), t, w, c, p, b);
  }
  @Put(":workspaceId/cycles/:cycleId/participants/:participationId/positions")
  @Header("Cache-Control", "no-store")
  setPositionCount(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("participationId") p: string,
    @Body() b: unknown,
  ) {
    return this.service.setPositionCount(fromNodeHeaders(r.headers), t, w, c, p, b);
  }
  @Put(":workspaceId/cycles/:cycleId/participants/:participationId/reactivate")
  @Header("Cache-Control", "no-store")
  reactivateParticipant(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("participationId") p: string,
  ) {
    return this.service.reactivateParticipant(fromNodeHeaders(r.headers), t, w, c, p);
  }
  @Put(":workspaceId/cycles/:cycleId/participants/:participationId/shares")
  @Header("Cache-Control", "no-store")
  setPositionShares(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("participationId") p: string,
    @Body() b: unknown,
  ) {
    return this.service.setPositionShares(fromNodeHeaders(r.headers), t, w, c, p, b);
  }
  @Put(":workspaceId/cycles/:cycleId/participants/:participationId/profile")
  @Header("Cache-Control", "no-store")
  updateParticipantProfile(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("participationId") p: string,
    @Body() b: unknown,
  ) {
    return this.service.updateParticipantProfile(fromNodeHeaders(r.headers), t, w, c, p, b);
  }
  @Post(":workspaceId/cycles/:cycleId/participants/:participationId/profile/phone-availability")
  @Header("Cache-Control", "no-store")
  checkParticipantPhoneAvailability(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("participationId") p: string,
    @Body() b: unknown,
  ) {
    return this.service.checkParticipantPhoneAvailability(
      fromNodeHeaders(r.headers),
      t,
      w,
      c,
      p,
      b,
    );
  }
  // ---------------------------------------------------------------- profile photo requests
  @Get(":workspaceId/photo-requests")
  @Header("Cache-Control", "no-store")
  photoRequests(@Req() r: Request, @Param("tenantId") t: string, @Param("workspaceId") w: string) {
    return this.service.photoRequests(fromNodeHeaders(r.headers), t, w);
  }
  @Get(":workspaceId/photo-requests/:requestId/image")
  async photoRequestImage(@Req() r: Request, @Param("tenantId") t: string, @Param("workspaceId") w: string, @Param("requestId") id: string, @Res() response: ServerResponse) {
    const file = await this.service.photoRequestImage(fromNodeHeaders(r.headers), t, w, id);
    response.setHeader("Content-Type", file.mediaType);
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    createReadStream(file.path).pipe(response);
  }
  @Post(":workspaceId/photo-requests/:requestId/approve")
  @Header("Cache-Control", "no-store")
  approvePhotoRequest(@Req() r: Request, @Param("tenantId") t: string, @Param("workspaceId") w: string, @Param("requestId") id: string) {
    return this.service.decidePhotoRequest(fromNodeHeaders(r.headers), t, w, id, "APPROVED", {});
  }
  @Post(":workspaceId/photo-requests/:requestId/reject")
  @Header("Cache-Control", "no-store")
  rejectPhotoRequest(@Req() r: Request, @Param("tenantId") t: string, @Param("workspaceId") w: string, @Param("requestId") id: string, @Body() b: unknown) {
    return this.service.decidePhotoRequest(fromNodeHeaders(r.headers), t, w, id, "REJECTED", b);
  }
  @Post(":workspaceId/cycles/:cycleId/participants/:participationId/avatar")
  @Header("Cache-Control", "no-store")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: MAX_MEMBER_AVATAR_BYTES },
    }),
  )
  uploadParticipantAvatar(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("participationId") p: string,
    @UploadedFile() file: UploadedFilePart | undefined,
  ) {
    return this.service.uploadParticipantAvatar(
      fromNodeHeaders(r.headers),
      t,
      w,
      c,
      p,
      file,
    );
  }
  @Delete(":workspaceId/cycles/:cycleId/participants/:participationId")
  @Header("Cache-Control", "no-store")
  deactivateParticipant(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("participationId") p: string,
  ) {
    return this.service.deactivateParticipant(fromNodeHeaders(r.headers), t, w, c, p);
  }
  @Post(":workspaceId/cycles/:cycleId/participants")
  @Header("Cache-Control", "no-store")
  enroll(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Body() b: unknown,
  ) {
    return this.service.enroll(fromNodeHeaders(r.headers), t, w, c, b);
  }
  @Post(":workspaceId/cycles/:cycleId/participants/import")
  @Header("Cache-Control", "no-store")
  importParticipant(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Body() b: unknown,
  ) {
    return this.service.enroll(fromNodeHeaders(r.headers), t, w, c, b, true);
  }
  @Put(":workspaceId/cycles/:cycleId/participants/:participationId/continue")
  @Header("Cache-Control", "no-store")
  setContinueNextCycle(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("participationId") p: string,
    @Body() b: unknown,
  ) {
    return this.service.setContinueNextCycle(fromNodeHeaders(r.headers), t, w, c, p, b);
  }
  @Post(":workspaceId/cycles/:cycleId/participants/:participationId/remove")
  @Header("Cache-Control", "no-store")
  removeParticipant(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("participationId") p: string,
  ) {
    return this.service.removeParticipant(fromNodeHeaders(r.headers), t, w, c, p);
  }
  @Put(":workspaceId/cycles/:cycleId/participants/:participationId/fraction")
  @Header("Cache-Control", "no-store")
  updateParticipantFraction(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("participationId") p: string,
    @Body() b: unknown,
  ) {
    return this.service.updateParticipantFraction(fromNodeHeaders(r.headers), t, w, c, p, b);
  }
  @Post(":workspaceId/cycles/:cycleId/participants/:participationId/share-holders")
  @Header("Cache-Control", "no-store")
  addShareHolder(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("participationId") p: string,
    @Body() b: unknown,
  ) {
    return this.service.addShareHolder(fromNodeHeaders(r.headers), t, w, c, p, b);
  }
  @Delete(":workspaceId/cycles/:cycleId/participants/:participationId/share-holders/:shareHolderId")
  @Header("Cache-Control", "no-store")
  removeShareHolder(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("participationId") p: string,
    @Param("shareHolderId") cp: string,
  ) {
    return this.service.removeShareHolder(fromNodeHeaders(r.headers), t, w, c, p, cp);
  }
  @Get(":workspaceId/cycles/:cycleId/activation-readiness")
  @Header("Cache-Control", "no-store")
  readiness(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
  ) {
    return this.service.activationReadiness(
      fromNodeHeaders(r.headers),
      t,
      w,
      c,
    );
  }
  @Post(":workspaceId/cycles/:cycleId/activate")
  @Header("Cache-Control", "no-store")
  activate(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Body() b: unknown,
  ) {
    return this.service.activate(fromNodeHeaders(r.headers), t, w, c, b);
  }
  @Get(":workspaceId/cycles/:cycleId/closeout")
  @Header("Cache-Control", "no-store")
  closeout(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
  ) {
    return this.service.closeout(fromNodeHeaders(r.headers), t, w, c);
  }
  @Post(":workspaceId/cycles/:cycleId/finish/code")
  @Header("Cache-Control", "no-store")
  requestFinishCode(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
  ) {
    return this.service.requestFinishCode(fromNodeHeaders(r.headers), t, w, c);
  }
  @Post(":workspaceId/cycles/:cycleId/finish")
  @Header("Cache-Control", "no-store")
  finish(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Body() body: unknown,
  ) {
    return this.service.finish(fromNodeHeaders(r.headers), t, w, c, body);
  }
  @Get(":workspaceId/cycles/:cycleId/reconciliation")
  @Header("Cache-Control", "no-store")
  reconciliation(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
  ) {
    return this.service.reconciliation(fromNodeHeaders(r.headers), t, w, c);
  }
  @Post(":workspaceId/cycles/:cycleId/reconcile")
  @Header("Cache-Control", "no-store")
  reconcile(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
  ) {
    return this.service.reconcile(fromNodeHeaders(r.headers), t, w, c);
  }
  @Post(":workspaceId/cycles/:cycleId/distribute")
  @Header("Cache-Control", "no-store")
  distribute(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
  ) {
    return this.service.distribute(fromNodeHeaders(r.headers), t, w, c);
  }

  // Payout endpoints
  @Get(":workspaceId/cycles/:cycleId/payouts/current")
  @Header("Cache-Control", "no-store")
  currentPayout(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
  ) {
    return this.service.currentPayout(fromNodeHeaders(r.headers), t, w, c);
  }
  
  @Get(":workspaceId/cycles/:cycleId/payouts/history")
  @Header("Cache-Control", "no-store")
  payoutHistory(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Query() q: unknown,
  ) {
    return this.service.payoutHistory(fromNodeHeaders(r.headers), t, w, c, q);
  }
  
  @Get(":workspaceId/cycles/:cycleId/payouts/eligible-positions")
  @Header("Cache-Control", "no-store")
  eligiblePositions(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Query("round") round?: string,
  ) {
    return this.service.eligiblePositions(fromNodeHeaders(r.headers), t, w, c, round ? Number(round) : undefined);
  }
  
  @Post(":workspaceId/cycles/:cycleId/payouts/select-winner")
  @Header("Cache-Control", "no-store")
  async selectWinner(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Body() b: unknown,
  ) {
    const result = await this.service.selectWinner(fromNodeHeaders(r.headers), t, w, c, b);
    const body = b as { positionNumber?: number; memberId?: string; round?: number };
    if (result && body.positionNumber) {
      emitDrawEvent(t, w, {
        kind: "confirmed",
        cycleId: c,
        round: body.round ?? 0,
        positionNumber: body.positionNumber,
        memberName: (result as any).winner?.memberName ?? "",
      });
    }
    return result;
  }

  @Post(":workspaceId/cycles/:cycleId/payouts/draw-broadcast")
  @Header("Cache-Control", "no-store")
  async drawBroadcast(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Body() b: { event?: unknown },
  ) {
    // Only the EQUB's own officers run the draw; anyone else could show a false winner.
    await this.service.authorizeDrawBroadcast(fromNodeHeaders(r.headers), t, w, c);
    const event = drawEventFrom(b?.event, c);
    if (!event) throw new BadRequestException("Unknown draw event.");
    emitDrawEvent(t, w, event);
    return { ok: true };
  }

  @Sse(":workspaceId/cycles/:cycleId/payouts/draw-stream")
  async drawStream(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
  ) {
    // Checked before the stream opens, so an outsider gets a plain 401/403 instead of member names.
    await this.service.authorizeDrawStream(fromNodeHeaders(r.headers), t, w, c);
    return drawStream(t, w, c);
  }
  
  @Post(":workspaceId/cycles/:cycleId/payouts/authorize")
  @Header("Cache-Control", "no-store")
  authorizePayout(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Body() b: unknown,
  ) {
    return this.service.authorizePayout(fromNodeHeaders(r.headers), t, w, c, b);
  }
  
  @Post(":workspaceId/cycles/:cycleId/payouts/fulfill")
  @Header("Cache-Control", "no-store")
  fulfillPayout(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Body() b: unknown,
  ) {
    return this.service.fulfillPayout(fromNodeHeaders(r.headers), t, w, c, b);
  }

  @Post(":workspaceId/cycles/:cycleId/payouts/sell-turn")
  @Header("Cache-Control", "no-store")
  sellTurn(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Body() b: unknown,
  ) {
    return this.service.sellTurn(fromNodeHeaders(r.headers), t, w, c, b);
  }

  @Post(":workspaceId/cycles/:cycleId/payouts/sell-for-income")
  @Header("Cache-Control", "no-store")
  sellRoundForIncome(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Body() b: unknown,
  ) {
    return this.service.sellRoundForIncome(fromNodeHeaders(r.headers), t, w, c, b);
  }

  @Get(":workspaceId/cycles/:cycleId/income")
  @Header("Cache-Control", "no-store")
  getCycleIncome(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
  ) {
    return this.service.getCycleIncome(fromNodeHeaders(r.headers), t, w, c);
  }

  @Post(":workspaceId/cycles/:cycleId/income")
  @Header("Cache-Control", "no-store")
  recordCycleIncome(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Body() b: unknown,
  ) {
    return this.service.recordCycleIncome(fromNodeHeaders(r.headers), t, w, c, b);
  }

  @Get(":workspaceId/cycles/:cycleId/payouts/available-positions")
  @Header("Cache-Control", "no-store")
  getAvailablePositions(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Query("round") round?: string,
  ) {
    return this.service.getAvailablePositions(fromNodeHeaders(r.headers), t, w, c, round);
  }

  @Get(":workspaceId/cycles/:cycleId/turn-transfers")
  @Header("Cache-Control", "no-store")
  getTurnTransfers(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
  ) {
    return this.service.getTurnTransfers(fromNodeHeaders(r.headers), t, w, c);
  }

  // ============================================================================
  // BUY REQUEST ENDPOINTS
  // ============================================================================

  @Get(":workspaceId/cycles/:cycleId/payouts/buy-requests")
  @Header("Cache-Control", "no-store")
  listBuyRequests(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Query("round") round?: string,
  ) {
    return this.service.listBuyRequests(fromNodeHeaders(r.headers), t, w, c, round ? Number(round) : undefined);
  }

  @Post(":workspaceId/cycles/:cycleId/payouts/buy-requests")
  @Header("Cache-Control", "no-store")
  registerBuyRequest(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Body() b: unknown,
  ) {
    return this.service.registerBuyRequest(fromNodeHeaders(r.headers), t, w, c, b);
  }

  @Post(":workspaceId/cycles/:cycleId/payouts/buy-requests/:requestId/cancel")
  @Header("Cache-Control", "no-store")
  cancelBuyRequest(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("requestId") requestId: string,
  ) {
    return this.service.cancelBuyRequest(fromNodeHeaders(r.headers), t, w, c, requestId);
  }

  // ============================================================================
  // EXPENSE ENDPOINTS
  // ============================================================================

  @Get(":workspaceId/cycles/:cycleId/expenses")
  @Header("Cache-Control", "no-store")
  async getCycleExpenses(
    @Param("tenantId") tenantId: string,
    @Param("workspaceId") workspaceId: string,
    @Param("cycleId") cycleId: string,
    @Query() query: unknown,
    @Req() request: Request,
  ) {
    return this.service.getCycleExpenses(
      fromNodeHeaders(request.headers), tenantId, workspaceId, cycleId,
      query,
    );
  }

  @Post(":workspaceId/cycles/:cycleId/expenses")
  @Header("Cache-Control", "no-store")
  async recordCycleExpense(
    @Param("tenantId") tenantId: string,
    @Param("workspaceId") workspaceId: string,
    @Param("cycleId") cycleId: string,
    @Body() body: unknown,
    @Req() request: Request,
  ) {
    return this.service.recordCycleExpense(
      fromNodeHeaders(request.headers), tenantId, workspaceId, cycleId,
      body,
    );
  }

  @Post(":workspaceId/cycles/:cycleId/expenses/:expenseId/submit")
  @Header("Cache-Control", "no-store")
  async submitCycleExpense(
    @Param("tenantId") tenantId: string,
    @Param("workspaceId") workspaceId: string,
    @Param("cycleId") cycleId: string,
    @Param("expenseId") expenseId: string,
    @Req() request: Request,
  ) {
    return this.service.submitCycleExpense(
      fromNodeHeaders(request.headers), tenantId, workspaceId, cycleId,
      expenseId,
    );
  }

  @Post(":workspaceId/cycles/:cycleId/expenses/:expenseId/review")
  @Header("Cache-Control", "no-store")
  async reviewCycleExpense(
    @Param("tenantId") tenantId: string,
    @Param("workspaceId") workspaceId: string,
    @Param("cycleId") cycleId: string,
    @Param("expenseId") expenseId: string,
    @Body() body: unknown,
    @Req() request: Request,
  ) {
    return this.service.reviewCycleExpense(
      fromNodeHeaders(request.headers), tenantId, workspaceId, cycleId,
      expenseId,
      body,
    );
  }

  @Get(":workspaceId/cycles/:cycleId/expenses/:expenseId/history")
  @Header("Cache-Control", "no-store")
  async getCycleExpenseHistory(
    @Param("tenantId") tenantId: string,
    @Param("workspaceId") workspaceId: string,
    @Param("cycleId") cycleId: string,
    @Param("expenseId") expenseId: string,
    @Req() request: Request,
  ) {
    return this.service.getCycleExpenseHistory(
      fromNodeHeaders(request.headers), tenantId, workspaceId, cycleId,
      expenseId,
    );
  }

  // ============================================================================
  // WORKSPACE SETTINGS ENDPOINTS
  // ============================================================================

  @Get(":workspaceId/financial-amount-settings")
  @Header("Cache-Control", "no-store")
  getFinancialAmountSettings(@Req() r: Request, @Param("tenantId") t: string, @Param("workspaceId") w: string) {
    return this.service.getFinancialAmountSettings(fromNodeHeaders(r.headers), t, w);
  }
  @Patch(":workspaceId/financial-amount-settings")
  @Header("Cache-Control", "no-store")
  saveFinancialAmountSettings(@Req() r: Request, @Param("tenantId") t: string, @Param("workspaceId") w: string, @Body() b: unknown) {
    return this.service.saveFinancialAmountSettings(fromNodeHeaders(r.headers), t, w, b);
  }
  @Delete(":workspaceId/financial-amount-settings/custom/:group/:customId")
  @Header("Cache-Control", "no-store")
  deleteFinancialCustomAmount(@Req() r: Request, @Param("tenantId") t: string, @Param("workspaceId") w: string, @Param("group") g: string, @Param("customId") cid: string) {
    return this.service.deleteFinancialCustomAmount(fromNodeHeaders(r.headers), t, w, g, cid);
  }
  @Patch(":workspaceId/profile")
  @Header("Cache-Control", "no-store")
  updateWorkspaceProfile(@Req() r: Request, @Param("tenantId") t: string, @Param("workspaceId") w: string, @Body() b: unknown) {
    return this.service.updateWorkspaceProfile(fromNodeHeaders(r.headers), t, w, b);
  }
  @Patch(":workspaceId/name")
  @Header("Cache-Control", "no-store")
  renameWorkspace(@Req() r: Request, @Param("tenantId") t: string, @Param("workspaceId") w: string, @Body() b: unknown) {
    return this.service.renameWorkspace(fromNodeHeaders(r.headers), t, w, b);
  }
}
