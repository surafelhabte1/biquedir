import "reflect-metadata";

import { auth } from "@biquedir/auth";
import { NestFactory } from "@nestjs/core";
import { toNodeHandler } from "better-auth/node";

import { AppModule } from "./app.module.js";
import { readApiEnvironment } from "./bootstrap/environment.js";

async function bootstrap(): Promise<void> {
  const environment = readApiEnvironment();

  const app = await NestFactory.create(AppModule, {
    bodyParser: false,
  });

  const httpAdapter = app.getHttpAdapter();
  const expressApp = httpAdapter.getInstance();

  expressApp.all("/api/auth/*splat", toNodeHandler(auth));

  await app.listen(environment.port);

  console.log(
    `BIQUEDIR API listening on port ${environment.port} (${environment.nodeEnv})`,
  );
}

void bootstrap();
