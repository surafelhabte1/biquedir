import { Body, Controller, Header, Param, Post, Req, Res } from "@nestjs/common";
import { fromNodeHeaders } from "better-auth/node";
import { createReadStream } from "node:fs";
import type { IncomingHttpHeaders, ServerResponse } from "node:http";
import { MemberResolveService } from "./member-resolve.service.js";

type Request = { headers: IncomingHttpHeaders };

const scopeOf = (product: string) => (product.toUpperCase() === "EDIR" ? "EDIR" : "EQUB");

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
    return this.service.resolve(fromNodeHeaders(r.headers), t, scopeOf(product), b);
  }

  /** The existing profile photo of the person the number belongs to. POST keeps the number out of URLs. */
  @Post("resolve/:product/photo")
  async photo(
    @Req() r: Request,
    @Param("tenantId") t: string,
    @Param("product") product: string,
    @Body() b: unknown,
    @Res() response: ServerResponse,
  ) {
    const file = await this.service.photo(fromNodeHeaders(r.headers), t, scopeOf(product), b);
    response.statusCode = 200;
    response.setHeader("Content-Type", file.mediaType);
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    createReadStream(file.path).pipe(response);
  }
}
