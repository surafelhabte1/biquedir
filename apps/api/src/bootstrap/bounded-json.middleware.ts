import { BadRequestException, type NestMiddleware } from "@nestjs/common";
import type { IncomingMessage, ServerResponse } from "node:http";

/** Scoped, bounded parsing: Better Auth continues to receive untouched bodies. */
export class BoundedJsonMiddleware implements NestMiddleware {
  use(request: IncomingMessage & { body?: unknown }, response: ServerResponse, next: (error?: Error) => void) {
    response.setHeader("Cache-Control", "no-store");
    if (request.method !== "POST" && request.method !== "PATCH" && request.method !== "PUT") return next();
    if (request.headers["content-type"]?.split(";")[0]?.trim().toLowerCase() !== "application/json") return next(new BadRequestException());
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
