import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";
import { PersonService } from "./person.service.js";

@Controller("api/platform/tenants/:tenantId/persons")
export class PersonController {
  private readonly service = new PersonService();

  @Get(":personId")
  @Header("Cache-Control", "no-store")
  retrieve(
    @Req() request: { headers: IncomingHttpHeaders },
    @Param("tenantId") tenantId: string,
    @Param("personId") personId: string,
    @Query("workspaceId") workspaceId?: string,
  ) {
    return this.service.retrieve(
      fromNodeHeaders(request.headers),
      tenantId,
      personId,
      workspaceId,
    );
  }

  @Post("lookup")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  lookup(
    @Req() request: { headers: IncomingHttpHeaders },
    @Param("tenantId") tenantId: string,
    @Query("workspaceId") workspaceId: string | undefined,
    @Query("excludeWorkspaceId") excludeWorkspaceId: string | undefined,
    @Body() body: unknown,
  ) {
    return this.service.lookup(
      fromNodeHeaders(request.headers),
      tenantId,
      body,
      workspaceId,
      excludeWorkspaceId,
    );
  }

  @Post("edir-member")
  @Header("Cache-Control", "no-store")
  createEdirMember(
    @Req() request: { headers: IncomingHttpHeaders },
    @Param("tenantId") tenantId: string,
    @Query("workspaceId") workspaceId: string | undefined,
    @Body() body: unknown,
  ) {
    return this.service.createEdirMember(
      fromNodeHeaders(request.headers), tenantId, body, workspaceId,
    );
  }

  @Post()
  @Header("Cache-Control", "no-store")
  create(
    @Req() request: { headers: IncomingHttpHeaders },
    @Param("tenantId") tenantId: string,
    @Query("workspaceId") workspaceId: string | undefined,
    @Body() body: unknown,
  ) {
    return this.service.create(
      fromNodeHeaders(request.headers),
      tenantId,
      body,
      workspaceId,
    );
  }
}
