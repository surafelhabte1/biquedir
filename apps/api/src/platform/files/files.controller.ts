import {
  BadRequestException,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { fromNodeHeaders } from "better-auth/node";
import { createReadStream } from "node:fs";
import type { IncomingHttpHeaders, ServerResponse } from "node:http";
import {
  MAX_EVIDENCE_BYTES,
  PlatformFilesService,
  type UploadedFilePart,
} from "./files.service.js";
import { locateMemberAvatar } from "./member-avatar.js";

type Request = { headers: IncomingHttpHeaders };

@Controller("api/platform/tenants/:tenantId/files")
export class PlatformFilesController {
  private readonly service = new PlatformFilesService();

  @Post(":purpose")
  @Header("Cache-Control", "no-store")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_EVIDENCE_BYTES } }))
  upload(
    @Req() r: Request,
    @Param("tenantId") tenantId: string,
    @Param("purpose") purpose: string,
    @UploadedFile() file: UploadedFilePart | undefined,
  ) {
    return this.service.upload(
      fromNodeHeaders(r.headers),
      tenantId,
      purpose,
      file,
    );
  }

  @Get(":fileId")
  @Header("Cache-Control", "no-store")
  async download(
    @Req() r: Request,
    @Param("tenantId") tenantId: string,
    @Param("fileId") fileId: string,
    @Res() response: ServerResponse,
  ) {
    const file = await this.service.locate(
      fromNodeHeaders(r.headers),
      tenantId,
      fileId,
    );
    response.setHeader("Content-Type", file.mediaType);
    response.setHeader("Cache-Control", "no-store");
    // Inline so a receipt opens in the browser instead of forcing a save.
    response.setHeader(
      "Content-Disposition",
      `inline; filename="${file.filename.replace(/[^\w.\-]/g, "_")}"`,
    );
    createReadStream(file.path).pipe(response);
  }

  @Get("subscription-installments/:subscriptionId/:installmentId")
  @Header("Cache-Control", "no-store")
  async downloadSubscriptionInstallmentEvidence(
    @Req() r: Request,
    @Param("tenantId") tenantId: string,
    @Param("subscriptionId") subscriptionId: string,
    @Param("installmentId") installmentId: string,
    @Res() response: ServerResponse,
  ) {
    const file = await this.service.locateSubscriptionInstallmentEvidence(
      r.headers,
      tenantId,
      subscriptionId,
      installmentId,
    );
    response.setHeader("Content-Type", file.mediaType);
    response.setHeader("Cache-Control", "no-store");
    response.setHeader(
      "Content-Disposition",
      `inline; filename="${file.filename.replace(/[^\w.\-]/g, "_")}"`,
    );
    createReadStream(file.path).pipe(response);
  }
}

@Controller("api/platform/avatars")
export class PlatformMemberAvatarController {
  @Get(":memberUserId/:sourceTenantId/:fileId")
  @Header("Cache-Control", "no-store")
  async download(
    @Req() request: Request,
    @Param("memberUserId") memberUserId: string,
    @Param("sourceTenantId") sourceTenantId: string,
    @Param("fileId") fileId: string,
    @Query("tenantId") viewerTenantId: string | undefined,
    @Res() response: ServerResponse,
  ) {
    if (!viewerTenantId) throw new BadRequestException("Tenant is required.");
    const file = await locateMemberAvatar(
      fromNodeHeaders(request.headers),
      viewerTenantId,
      memberUserId,
      sourceTenantId,
      fileId,
    );
    response.setHeader("Content-Type", file.mediaType);
    response.setHeader("Cache-Control", "no-store");
    response.setHeader(
      "Content-Disposition",
      `inline; filename="${file.filename.replace(/[^\w.\-]/g, "_")}"`,
    );
    createReadStream(file.path).pipe(response);
  }
}
