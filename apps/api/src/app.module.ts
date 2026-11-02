import {
  Module,
  type MiddlewareConsumer,
  type NestModule,
} from "@nestjs/common";
import { WorkspaceResolutionController } from "./platform/identity-access/workspace-resolution.controller.js";
import { SelectedContextController } from "./platform/identity-access/selected-context.controller.js";
import { PersonController } from "./platform/person/person.controller.js";
import { PersonJsonMiddleware } from "./platform/person/person-json.middleware.js";
import { EdirController } from "./edir/workspace/edir.controller.js";
import { EqubWorkspaceController } from "./equb/workspace/workspace.controller.js";
import { EqubJsonMiddleware } from "./equb/workspace/equb-json.middleware.js";
import { PlatformWorkspaceManagementController } from "./platform/workspace-management/workspace-management.controller.js";

@Module({
  controllers: [
    WorkspaceResolutionController,
    SelectedContextController,
    PersonController,
    EdirController,
    EqubWorkspaceController,
    PlatformWorkspaceManagementController,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(PersonJsonMiddleware)
      .forRoutes(PersonController, EdirController);
    consumer.apply(EqubJsonMiddleware).forRoutes(EqubWorkspaceController);
  }
}
