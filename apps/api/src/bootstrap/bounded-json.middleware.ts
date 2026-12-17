import { BadRequestException, type NestMiddleware } from "@nestjs/common";
import type { IncomingMessage, ServerResponse } from "node:http";

const memberAvatarUploadPath =
  /^\/api\/(?:edir\/tenants\/[^/]+\/workspaces\/[^/]+\/memberships\/[^/]+|equb\/tenants\/[^/]+\/workspaces\/[^/]+\/cycles\/[^/]+\/participants\/[^/]+)\/avatar$/;

/** Scoped, bounded parsing: Better Auth continues to receive untouched bodies. */
export class BoundedJsonMiddleware implements NestMiddleware {
  use(request: IncomingMessage & { body?: unknown }, response: ServerResponse, next: (error?: Error) => void) {
    response.setHeader("Cache-Control", "no-store");
    if (request.method !== "POST" && request.method !== "PATCH" && request.method !== "PUT") return next();
    const contentType = request.headers["content-type"]?.split(";")[0]?.trim().toLowerCase();
    const path = request.url?.split("?")[0];
    if (
      contentType === "multipart/form-data" &&
      path &&
      memberAvatarUploadPath.test(path)
    ) {
      return next();
    }
    if (contentType !== "application/json") return next(new BadRequestException());
    // Nest's JSON body parser runs before controller middleware. In that case
    // the request stream has already ended, so validate the parsed body and
    // continue instead of attaching listeners that can never fire.
    if (request.body !== undefined) {
      const serialized = JSON.stringify(request.body);
      if (serialized === undefined || Buffer.byteLength(serialized) > 16384) {
        return next(new BadRequestException());
      }
      return next();
    }
    const chunks: Buffer[] = [];
    let size = 0;
    let finished = false;
    const finish = (error?: Error) => {
      if (finished) return;
      finished = true;
      request.removeListener("data", data);
      request.removeListener("end", end);
      request.removeListener("error", fail);
      request.resume();
      next(error);
    };
    const data = (chunk: Buffer) => {
      size += chunk.length;
      if (size > 16384) return finish(new BadRequestException());
      chunks.push(chunk);
    };
    const end = () => {
      try { request.body = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
      catch { return finish(new BadRequestException()); }
      finish();
    };
    const fail = () => finish(new BadRequestException());
    request.on("data", data).once("end", end).once("error", fail);
  }
}
