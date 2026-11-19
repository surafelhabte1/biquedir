import { Body, Controller, Get, Header, Param, Post, Req } from "@nestjs/common";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";
import { EqubPayoutService } from "./payout.service.js";

type Request = { headers: IncomingHttpHeaders };

@Controller("api/equb/tenants/:tenantId/workspaces/:workspaceId/cycles/:cycleId/payout-records")
export class EqubPayoutController {
  private readonly service = new EqubPayoutService();

  @Get()
  @Header("Cache-Control", "no-store")
  table(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
  ) {
    return this.service.table(fromNodeHeaders(r.headers), t, w, c);
  }

  @Post("exit-settlements/:settlementId/pay")
  @Header("Cache-Control", "no-store")
  payExitSettlement(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("settlementId") s: string,
    @Body() b: unknown,
  ) {
    return this.service.payExitSettlement(fromNodeHeaders(r.headers), t, w, c, s, b);
  }

  @Get(":payoutId")
  @Header("Cache-Control", "no-store")
  detail(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("payoutId") p: string,
  ) {
    return this.service.detail(fromNodeHeaders(r.headers), t, w, c, p);
  }

  @Post(":payoutId/disbursements")
  @Header("Cache-Control", "no-store")
  disburse(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("payoutId") p: string,
    @Body() b: unknown,
  ) {
    return this.service.disburse(fromNodeHeaders(r.headers), t, w, c, p, b);
  }

  @Post(":payoutId/finish")
  @Header("Cache-Control", "no-store")
  finish(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("payoutId") p: string,
  ) {
    return this.service.finish(fromNodeHeaders(r.headers), t, w, c, p);
  }
}
