import { Body, Controller, Get, Header, Param, Post, Req, Res, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { fromNodeHeaders } from "better-auth/node";
import { createReadStream } from "node:fs";
import type { IncomingHttpHeaders, ServerResponse } from "node:http";
import { MAX_PHOTO_BYTES, ProfilePhotoService, type PhotoFilePart } from "./profile-photo.service.js";

type Request = { headers: IncomingHttpHeaders };

function sendImage(response: ServerResponse, file: { path: string; mediaType: string }, cache: string) {
  response.setHeader("Content-Type", file.mediaType);
  response.setHeader("Cache-Control", cache);
  response.setHeader("X-Content-Type-Options", "nosniff");
  createReadStream(file.path).pipe(response);
}

@Controller("api/profile-photos")
export class ProfilePhotoController {
  private readonly service = new ProfilePhotoService();

  /** The signed-in person's photo and their latest photo request. */
  @Get("me")
  @Header("Cache-Control", "no-store")
  me(@Req() request: Request) {
    return this.service.me(fromNodeHeaders(request.headers));
  }

  @Post("me/request")
  @Header("Cache-Control", "no-store")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_PHOTO_BYTES } }))
  requestPhoto(@Req() request: Request, @UploadedFile() file: PhotoFilePart | undefined) {
    return this.service.requestPhoto(fromNodeHeaders(request.headers), file);
  }

  @Post("me/request/cancel")
  @Header("Cache-Control", "no-store")
  cancel(@Req() request: Request) {
    return this.service.cancelRequest(fromNodeHeaders(request.headers));
  }

  @Get("me/request/image")
  async myRequestImage(@Req() request: Request, @Res() response: ServerResponse) {
    sendImage(response, await this.service.myRequestImage(fromNodeHeaders(request.headers)), "no-store");
  }

  /** Approved photo. The URL carries the photo's version, so browsers may keep it. */
  @Get("users/:userId")
  async userPhoto(@Req() request: Request, @Param("userId") userId: string, @Res() response: ServerResponse) {
    sendImage(response, await this.service.userPhoto(fromNodeHeaders(request.headers), userId), "private, max-age=86400");
  }

  // ---------------------------------------------------------------- EDIR officers

  @Get("tenants/:tenantId/edir/:workspaceId/requests")
  @Header("Cache-Control", "no-store")
  list(@Req() request: Request, @Param("tenantId") tenantId: string, @Param("workspaceId") workspaceId: string) {
    return this.service.listForWorkspace(fromNodeHeaders(request.headers), tenantId, workspaceId);
  }

  @Get("tenants/:tenantId/edir/:workspaceId/requests/:requestId/image")
  async requestImage(@Req() request: Request, @Param("tenantId") tenantId: string, @Param("workspaceId") workspaceId: string, @Param("requestId") requestId: string, @Res() response: ServerResponse) {
    sendImage(response, await this.service.requestImage(fromNodeHeaders(request.headers), tenantId, workspaceId, requestId), "no-store");
  }

  @Post("tenants/:tenantId/edir/:workspaceId/requests/:requestId/approve")
  @Header("Cache-Control", "no-store")
  approve(@Req() request: Request, @Param("tenantId") tenantId: string, @Param("workspaceId") workspaceId: string, @Param("requestId") requestId: string) {
    return this.service.decide(fromNodeHeaders(request.headers), tenantId, workspaceId, requestId, "APPROVED", {});
  }

  @Post("tenants/:tenantId/edir/:workspaceId/requests/:requestId/reject")
  @Header("Cache-Control", "no-store")
  reject(@Req() request: Request, @Param("tenantId") tenantId: string, @Param("workspaceId") workspaceId: string, @Param("requestId") requestId: string, @Body() body: unknown) {
    return this.service.decide(fromNodeHeaders(request.headers), tenantId, workspaceId, requestId, "REJECTED", body);
  }
}
