import {
  Controller,
  Get,
  Header,
  Req,
  UnauthorizedException,
} from "@nestjs/common";
import { auth, resolveWorkspaceContexts } from "@biquedir/auth";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";

@Controller("api/platform")
export class WorkspaceResolutionController {
  @Get("workspace-resolution")
  @Header("Cache-Control", "no-store")
  async resolve(@Req() request: { headers: IncomingHttpHeaders }) {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
    });
    if (!session?.user?.id) throw new UnauthorizedException();
    return resolveWorkspaceContexts(session.user.id);
  }
}
