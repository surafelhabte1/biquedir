import { Body, Controller, Get, Header, Param, Post, Req } from "@nestjs/common";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";
import { EqubPayoutSignatureService } from "./signatures.service.js";

type Request = { headers: IncomingHttpHeaders };

@Controller("api/equb/tenants/:tenantId/workspaces/:workspaceId/cycles/:cycleId/payouts/:payoutId/signatures")
export class EqubPayoutSignatureController {
  private readonly service = new EqubPayoutSignatureService();

  @Get()
  @Header("Cache-Control", "no-store")
  read(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("payoutId") p: string,
  ) {
    return this.service.read(fromNodeHeaders(r.headers), t, w, c, p);
  }

  @Post("codes")
  @Header("Cache-Control", "no-store")
  requestCodes(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("payoutId") p: string,
  ) {
    return this.service.requestCodes(fromNodeHeaders(r.headers), t, w, c, p);
  }

  @Post()
  @Header("Cache-Control", "no-store")
  sign(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("workspaceId") w: string,
    @Param("cycleId") c: string,
    @Param("payoutId") p: string,
    @Body() b: unknown,
  ) {
    return this.service.sign(fromNodeHeaders(r.headers), t, w, c, p, b);
  }
}
