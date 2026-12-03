import { Body, Controller, Delete, Get, Header, Param, Post, Put, Query, Req } from "@nestjs/common";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";
import { EqubSavingsService } from "./savings.service.js";

type Request = { headers: IncomingHttpHeaders };

@Controller("api/equb/tenants/:tenantId/workspaces/:workspaceId/cycles/:cycleId/savings")
export class EqubSavingsController {
  private readonly service = new EqubSavingsService();

  @Get("members")
  @Header("Cache-Control", "no-store")
  members(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Query() q: unknown,
  ) {
    return this.service.members(fromNodeHeaders(r.headers), t, w, c, q);
  }

  @Get("members/:participationId")
  @Header("Cache-Control", "no-store")
  memberDetail(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("participationId") p: string,
  ) {
    return this.service.memberDetail(fromNodeHeaders(r.headers), t, w, c, p);
  }

  @Get("rounds")
  @Header("Cache-Control", "no-store")
  rounds(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
  ) {
    return this.service.rounds(fromNodeHeaders(r.headers), t, w, c);
  }

  @Get("matrix")
  @Header("Cache-Control", "no-store")
  matrix(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
  ) {
    return this.service.matrix(fromNodeHeaders(r.headers), t, w, c);
  }

  @Get("obligations/:obligationId")
  @Header("Cache-Control", "no-store")
  cellDetail(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("obligationId") o: string,
  ) {
    return this.service.cellDetail(fromNodeHeaders(r.headers), t, w, c, o);
  }

  @Post("obligations/:obligationId/penalties")
  @Header("Cache-Control", "no-store")
  addPenaltyLegacy(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("obligationId") o: string,
    @Body() b: unknown,
  ) {
    return this.service.addPenaltyForObligation(fromNodeHeaders(r.headers), t, w, c, o, b);
  }

  @Post("penalties")
  @Header("Cache-Control", "no-store")
  addPenalty(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Body() b: unknown,
  ) {
    return this.service.addPenalty(fromNodeHeaders(r.headers), t, w, c, b);
  }

  @Put("penalties/:penaltyId/waive")
  @Header("Cache-Control", "no-store")
  waivePenalty(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("penaltyId") p: string,
    @Body() b: unknown,
  ) {
    return this.service.waivePenalty(fromNodeHeaders(r.headers), t, w, c, p, b);
  }

  @Get("history")
  @Header("Cache-Control", "no-store")
  history(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
  ) {
    return this.service.history(fromNodeHeaders(r.headers), t, w, c);
  }

  @Get("requests")
  @Header("Cache-Control", "no-store")
  requests(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
  ) {
    return this.service.pendingRequests(fromNodeHeaders(r.headers), t, w, c);
  }

  @Post("rounds")
  @Header("Cache-Control", "no-store")
  generate(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
  ) {
    return this.service.generateSchedule(fromNodeHeaders(r.headers), t, w, c);
  }

  @Post("subscription-installments/submit")
  @Header("Cache-Control", "no-store")
  submitSubscriptionInstallment(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Body() body: unknown,
  ) {
    return this.service.submitSubscriptionInstallment(fromNodeHeaders(r.headers), t, w, c, body);
  }

  @Delete("rounds/:roundNo")
  @Header("Cache-Control", "no-store")
  removeRound(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("roundNo") roundNo: string,
  ) {
    return this.service.removeRound(fromNodeHeaders(r.headers), t, w, c, roundNo);
  }

  @Post("payments")
  @Header("Cache-Control", "no-store")
  record(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Body() b: unknown,
  ) {
    return this.service.recordPayment(fromNodeHeaders(r.headers), t, w, c, b);
  }

  @Put("missed")
  @Header("Cache-Control", "no-store")
  markMissed(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Body() b: unknown,
  ) {
    return this.service.markMissed(fromNodeHeaders(r.headers), t, w, c, b);
  }

  @Put("requests/:requestId")
  @Header("Cache-Control", "no-store")
  review(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("requestId") requestId: string,
    @Body() b: unknown,
  ) {
    return this.service.reviewRequest(fromNodeHeaders(r.headers), t, w, c, requestId, b);
  }
}
