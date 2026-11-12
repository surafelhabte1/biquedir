import { AsyncLocalStorage } from "node:async_hooks";
import type { NestMiddleware } from "@nestjs/common";
import type { IncomingMessage, ServerResponse } from "node:http";

interface RequestStore {
  ip: string;
  userAgent: string;
}

const storage = new AsyncLocalStorage<RequestStore>();

export function getRequestContext(): RequestStore | undefined {
  return storage.getStore();
}

export class RequestContextMiddleware implements NestMiddleware {
  use(req: IncomingMessage, _res: ServerResponse, next: () => void) {
    const forwarded = req.headers["x-forwarded-for"];
    const ip =
      (typeof forwarded === "string" ? forwarded.split(",")[0]?.trim() : undefined) ??
      (req.headers["x-real-ip"] as string | undefined) ??
      req.socket?.remoteAddress ??
      "";
    const userAgent = (req.headers["user-agent"] as string) ?? "";
    storage.run({ ip, userAgent }, next);
  }
}
