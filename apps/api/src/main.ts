import "reflect-metadata";

import { auth } from "@biquedir/auth";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { toNodeHandler } from "better-auth/node";

import { AppModule } from "./app.module.js";
import { readApiEnvironment } from "./bootstrap/environment.js";
import { enforceMaintenanceMode } from "./platform/maintenance/maintenance-enforcement.middleware.js";
import { ViewOnlySupportForbiddenFilter } from "./platform/support-access/view-only-support.filter.js";

async function bootstrap(): Promise<void> {
  const environment = readApiEnvironment();

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });

  const httpAdapter = app.getHttpAdapter();
  const expressApp = httpAdapter.getInstance();

  expressApp.all("/api/auth/*splat", toNodeHandler(auth));
  expressApp.use(enforceMaintenanceMode);
  // Better Auth handles its own request bodies on the route above. Parse JSON
  // for the Nest controllers registered after it so @Body() receives payloads.
  app.useBodyParser("json");
  app.useGlobalFilters(new ViewOnlySupportForbiddenFilter());

  await app.listen(environment.port);

  console.log(
    `BIQUEDIR API listening on port ${environment.port} (${environment.nodeEnv})`,
  );
}

void bootstrap();
