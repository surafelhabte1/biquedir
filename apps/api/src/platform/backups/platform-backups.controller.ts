import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { BadRequestException, ConflictException, Controller, Get, Header, Logger, Post, Req, ServiceUnavailableException, Body } from "@nestjs/common";
import { withPlatformUserTransaction } from "@biquedir/database";
import type { IncomingHttpHeaders } from "node:http";
import { requirePlatformAdmin } from "../platform-admin.js";

const execFileAsync = promisify(execFile);
type Request = { headers: IncomingHttpHeaders };
type BackupType = "FULL" | "DIFFERENTIAL" | "INCREMENTAL";
type JsonRecord = Record<string, unknown>;
const TYPE_CODES: Record<string, BackupType> = { full: "FULL", diff: "DIFFERENTIAL", incr: "INCREMENTAL", FULL: "FULL", DIFFERENTIAL: "DIFFERENTIAL", INCREMENTAL: "INCREMENTAL" };

function asRecord(value: unknown): JsonRecord | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as JsonRecord : null;
}

function asDate(value: unknown): string | null {
  const numeric = typeof value === "number" ? value : typeof value === "string" && /^\d+(\.\d+)?$/.test(value) ? Number(value) : NaN;
  if (Number.isFinite(numeric)) return new Date(numeric * 1000).toISOString();
  return null;
}

function nonNegativeNumber(value: unknown): number | null {
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(number) && number >= 0 ? number : null;
}

@Controller("api/platform/backups")
export class PlatformBackupsController {
  private readonly logger = new Logger(PlatformBackupsController.name);
  private running = false;

  private configuration() {
    if (process.platform === "win32") return null;
    const stanza = process.env.BIQUEDIR_PGBACKREST_STANZA?.trim();
    const binary = process.env.BIQUEDIR_PGBACKREST_BIN?.trim() || "pgbackrest";
    const config = process.env.BIQUEDIR_PGBACKREST_CONFIG?.trim();
    if (!stanza) return null;
    return { stanza, binary, config };
  }

  private async command(args: string[]) {
    const configuration = this.configuration();
    if (!configuration) throw new ServiceUnavailableException("pgBackRest is not configured for the platform.");
    const configuredArgs = configuration.config ? [`--config=${configuration.config}`] : [];
    try {
      const result = await execFileAsync(configuration.binary, [...configuredArgs, ...args], {
        timeout: Number(process.env.BIQUEDIR_PGBACKREST_TIMEOUT_MS) || 300_000,
        maxBuffer: 4 * 1024 * 1024,
        windowsHide: true,
        env: process.env,
      });
      return result.stdout;
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      this.logger.error(`pgBackRest command failed: ${detail}`);
      throw new ServiceUnavailableException("pgBackRest could not complete the request. Check the backup host configuration and logs.");
    }
  }

  private async readInfo() {
    const configuration = this.configuration();
    if (!configuration) return { configured: false, stanza: null, backups: [], latestArchivedWal: null, message: "Run the backup runner on Linux with pgBackRest installed and configure BIQUEDIR_PGBACKREST_STANZA." };
    const output = await this.command([`--stanza=${configuration.stanza}`, "--output=json", "info"]);
    let decoded: unknown;
    try { decoded = JSON.parse(output); }
    catch { throw new ServiceUnavailableException("pgBackRest returned an unreadable status response."); }
    const stanzas = Array.isArray(decoded) ? decoded : [];
    const stanza = stanzas.map(asRecord).find((item) => item?.name === configuration.stanza);
    if (!stanza) throw new ServiceUnavailableException("The configured pgBackRest stanza was not found.");
    const backups = (Array.isArray(stanza.backup) ? stanza.backup : []).map((item) => {
      const row = asRecord(item) ?? {};
      const timestamp = asRecord(row.timestamp) ?? {};
      const info = asRecord(row.info) ?? {};
      const repository = asRecord(info.repository) ?? {};
      const type = TYPE_CODES[String(row.type ?? "")] ?? "FULL";
      return {
        label: typeof row.label === "string" ? row.label : "pgBackRest backup",
        type,
        sizeBytes: nonNegativeNumber(repository.delta) ?? nonNegativeNumber(repository.size) ?? nonNegativeNumber(info.size),
        status: "COMPLETED",
        startedAt: asDate(timestamp.start),
        completedAt: asDate(timestamp.stop),
      };
    }).sort((left, right) => (right.startedAt ?? "").localeCompare(left.startedAt ?? ""));
    const archives = Array.isArray(stanza.archive) ? stanza.archive.map(asRecord).filter((archive): archive is JsonRecord => archive !== null) : [];
    const latestArchivedWal = archives.map((archive) => archive.max).filter((value): value is string => typeof value === "string").sort().at(-1) ?? null;
    return { configured: true, stanza: configuration.stanza, backups, latestArchivedWal };
  }

  @Get()
  @Header("Cache-Control", "no-store")
  async list(@Req() request: Request) {
    await requirePlatformAdmin(request.headers);
    return this.readInfo();
  }

  @Post("run")
  async run(@Req() request: Request, @Body() body: { type?: unknown }) {
    const actorUserId = await requirePlatformAdmin(request.headers);
    const type = typeof body?.type === "string" ? TYPE_CODES[body.type] : undefined;
    if (!type) throw new BadRequestException("Select a supported backup type.");
    const configuration = this.configuration();
    if (!configuration) throw new ServiceUnavailableException("pgBackRest is not configured for the platform.");
    if (this.running) throw new ConflictException("A platform backup is already running.");

    this.running = true;
    let result: { status: "COMPLETED" | "FAILED"; label?: string; message?: string };
    try {
      const pgBackRestType = type === "DIFFERENTIAL" ? "diff" : type === "INCREMENTAL" ? "incr" : "full";
      await this.command([`--stanza=${configuration.stanza}`, `--type=${pgBackRestType}`, "backup"]);
      const info = await this.readInfo();
      const newest = info.backups[0];
      result = { status: "COMPLETED", ...(newest ? { label: newest.label } : {}) };
    } catch (error) {
      result = { status: "FAILED", message: error instanceof Error ? error.message : "Backup failed." };
      await this.audit(actorUserId, "PLATFORM_BACKUP_FAILED", { type, stanza: configuration.stanza });
      throw error;
    } finally {
      this.running = false;
    }
    await this.audit(actorUserId, "PLATFORM_BACKUP_COMPLETED", { type, stanza: configuration.stanza, label: result.label ?? null });
    return result;
  }

  private async audit(actorUserId: string, action: string, details: Record<string, unknown>) {
    try {
      await withPlatformUserTransaction(actorUserId, (tx) => tx.auditAuditEvent.create({ data: {
        tenantId: null,
        actorUserId,
        effectiveActorUserId: actorUserId,
        domain: "PLATFORM",
        resourceType: "PLATFORM_BACKUP",
        action,
        correlationId: randomUUID(),
        contextJson: { source: "platform-admin", ...details },
      } }));
    } catch (error) {
      this.logger.error(`Could not record ${action} in the platform audit log.`, error instanceof Error ? error.stack : String(error));
    }
  }
}
