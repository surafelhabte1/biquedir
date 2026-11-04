import {
  Body,
  Controller,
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
type Request = { headers: IncomingHttpHeaders };
@Controller("api/edir/tenants/:tenantId/workspaces")
export class EdirController {
  private readonly workspaces = new EdirWorkspaceService();
  private readonly members = new EdirMembershipService();
  private readonly family = new EdirFamilyService();
  private readonly bylaws = new EdirBylawService();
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
