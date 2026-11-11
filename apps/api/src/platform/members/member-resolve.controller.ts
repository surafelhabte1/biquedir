import { Body, Controller, Header, Param, Post, Req } from "@nestjs/common";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";
import { MemberResolveService } from "./member-resolve.service.js";

type Request = { headers: IncomingHttpHeaders };

@Controller("api/platform/tenants/:tenantId/members")
export class MemberResolveController {
  private readonly service = new MemberResolveService();

  /** Step one of adding a member: what is this number already? */
  @Post("resolve/:product")
  @Header("Cache-Control", "no-store")
  resolve(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("product") product: string,
    @Body() b: unknown,
  ) {
    const scope = product.toUpperCase() === "EDIR" ? "EDIR" : "EQUB";
    return this.service.resolve(fromNodeHeaders(r.headers), t, scope, b);
  }
}
