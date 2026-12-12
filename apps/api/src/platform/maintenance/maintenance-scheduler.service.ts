import { Injectable, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { prisma } from "@biquedir/database";
import { queueMaintenanceSms } from "./maintenance-notifications.js";

type ActivationRow = { activated: boolean; enabled_by_user_id: string | null; reason: string | null; channels: string[] };

@Injectable()
export class MaintenanceScheduler implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  onModuleInit() {
    void this.activateDueMaintenance();
    this.timer = setInterval(() => void this.activateDueMaintenance(), 10_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async activateDueMaintenance() {
    if (this.running) return;
    this.running = true;
    try {
      const rows = await prisma.$queryRaw<ActivationRow[]>`SELECT * FROM app.activate_scheduled_maintenance()`;
      const result = rows[0];
      if (!result?.activated) return;
      if (result.channels.includes("SMS") && result.enabled_by_user_id) {
        void queueMaintenanceSms(result.enabled_by_user_id, `BIQUEDIR maintenance has started. ${result.reason ?? ""}`.trim(), "PLATFORM_MAINTENANCE_STARTED")
          .catch((error) => console.error("Could not queue scheduled maintenance SMS", error));
      }
    } catch (error) {
      console.error("Could not activate scheduled maintenance", error);
    } finally {
      this.running = false;
    }
  }
}
