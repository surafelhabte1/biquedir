import { createHash, randomUUID } from "node:crypto";
import { mkdir, writeFile, stat } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import type { IncomingHttpHeaders } from "node:http";
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  PayloadTooLargeException,
  UnauthorizedException,
  UnsupportedMediaTypeException,
} from "@nestjs/common";
import { Permissions, TenantContext } from "@biquedir/auth";
import { prisma, withTenantTransaction } from "@biquedir/database";
import {
  AuthenticationRequiredError,
  resolveAuthenticatedTenantRequest,
} from "../identity-access/authenticated-request.js";
import { requirePlatformAdmin } from "../platform-admin.js";

/** Minimal shape of a multer upload; the project does not carry @types/multer. */
export type UploadedFilePart = {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
};

export const MAX_EVIDENCE_BYTES = 5 * 1024 * 1024;

/** Evidence is a photo of a receipt or a statement, so images and PDF only. */
const ALLOWED: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

const PURPOSES = new Set(["payment-evidence", "profile-photo"]);
/** A profile photo (set by an officer when registering a member) is an image only. */
const PHOTO_PURPOSE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_PHOTO_BYTES = 3 * 1024 * 1024;

export function storageRoot() {
  return resolve(process.env.FILE_STORAGE_DIR ?? join(process.cwd(), "storage"));
}

export class PlatformFilesService {
  private async authenticated<T>(
    headers: Headers,
    tenantId: string,
    work: (tenant: string, userId: string) => Promise<T>,
  ): Promise<T> {
    try {
      const { authUserId, tenant } = await resolveAuthenticatedTenantRequest(headers, tenantId);
      return await withTenantTransaction(tenant.tenantId, async (tx) => {
        const user = await tx.platformUserAccount.findUnique({
          where: { userId: tenant.userId },
          select: { accountStatus: true, authUserId: true },
        });
        const active = await tx.platformTenant.findFirst({
          where: { tenantId: tenant.tenantId, lifecycleStatus: "ACTIVE" },
          select: { tenantId: true },
        });
        if (!active || user?.accountStatus !== "ACTIVE" || user.authUserId !== authUserId)
          throw new Permissions.AuthorizationDeniedError();
        return work(tenant.tenantId, tenant.userId);
      });
    } catch (error) {
      if (error instanceof AuthenticationRequiredError) throw new UnauthorizedException();
      if (
        error instanceof Permissions.AuthorizationDeniedError ||
        error instanceof TenantContext.TenantContextResolutionError
      )
        throw new ForbiddenException();
      throw error;
    }
  }

  /**
   * Any authenticated member of the tenant may attach evidence, because members
   * upload proof of their own payments before an officer reviews them.
   */
  upload(headers: Headers, tenantId: string, purpose: string, file: UploadedFilePart | undefined) {
    return this.authenticated(headers, tenantId, async (tenant, userId) => {
      if (!file) throw new BadRequestException("Choose a file to upload.");
      if (!PURPOSES.has(purpose)) throw new BadRequestException("Unknown upload purpose.");
      const extension = ALLOWED[file.mimetype];
      if (!extension)
        throw new UnsupportedMediaTypeException("Upload a JPEG, PNG, WebP image or a PDF.");
      if (file.size > MAX_EVIDENCE_BYTES)
        throw new PayloadTooLargeException("Evidence must be 5 MB or smaller.");
      if (purpose === "profile-photo" && !PHOTO_PURPOSE_TYPES.has(file.mimetype))
        throw new UnsupportedMediaTypeException("Upload a JPEG, PNG or WebP photo.");
      if (purpose === "profile-photo" && file.size > MAX_PHOTO_BYTES)
        throw new PayloadTooLargeException("The photo must be 3 MB or smaller.");

      const objectKey = `${tenant}/${purpose}/${randomUUID()}.${extension}`;
      const target = join(storageRoot(), objectKey);
      await mkdir(join(storageRoot(), tenant, purpose), { recursive: true });
      await writeFile(target, file.buffer);

      const row = await withTenantTransaction(tenant, (tx) =>
        tx.recordsFileObject.create({
          data: {
            tenantId: tenant,
            objectKey,
            filename: file.originalname.slice(0, 255),
            mediaType: file.mimetype,
            byteSize: BigInt(file.size),
            sha256Hex: createHash("sha256").update(file.buffer).digest("hex"),
            status: "ACTIVE",
            createdByUserId: userId,
          },
          select: { fileId: true, filename: true, mediaType: true, byteSize: true },
        }),
      );
      return {
        fileId: row.fileId,
        filename: row.filename,
        mediaType: row.mediaType,
        byteSize: Number(row.byteSize ?? 0),
      };
    });
  }

  /** Resolves a stored file for download, scoped to the tenant that owns it. */
  locate(headers: Headers, tenantId: string, fileId: string) {
    return this.authenticated(headers, tenantId, async (tenant) => {
      const row = await withTenantTransaction(tenant, (tx) =>
        tx.recordsFileObject.findFirst({
          where: { tenantId: tenant, fileId, status: "ACTIVE" },
          select: { objectKey: true, filename: true, mediaType: true },
        }),
      );
      if (!row) throw new NotFoundException();
      const root = storageRoot();
      const path = resolve(root, row.objectKey);
      // Never serve outside the storage root, whatever the stored key says.
      if (path !== root && !path.startsWith(root + sep)) throw new NotFoundException();
      if (!(await stat(path).catch(() => null))) throw new NotFoundException();
      return { path, filename: row.filename, mediaType: row.mediaType ?? "application/octet-stream" };
    });
  }

  /** Platform reviewers may view only the evidence attached to this subscription installment. */
  async locateSubscriptionInstallmentEvidence(headers: IncomingHttpHeaders, tenantId: string, subscriptionId: string, installmentId: string) {
    await requirePlatformAdmin(headers);
    const installment = await prisma.platformSubscriptionInstallment.findFirst({
      where: {
        tenantId,
        installmentId,
        subscriptionId,
        evidenceFileId: { not: null },
        subscriptionRef: { is: { productCode: "EQUB", billingMode: "PER_ROUND" } },
      },
      select: { tenantId: true, evidenceFileId: true },
    });
    if (!installment?.evidenceFileId) throw new NotFoundException();
    const file = await withTenantTransaction(installment.tenantId, (tx) => tx.recordsFileObject.findFirst({
      where: { tenantId: installment.tenantId, fileId: installment.evidenceFileId!, status: "ACTIVE" },
      select: { objectKey: true, filename: true, mediaType: true },
    }));
    if (!file) throw new NotFoundException();
    const root = storageRoot();
    const path = resolve(root, file.objectKey);
    if (path !== root && !path.startsWith(root + sep)) throw new NotFoundException();
    if (!(await stat(path).catch(() => null))) throw new NotFoundException();
    return { path, filename: file.filename, mediaType: file.mediaType ?? "application/octet-stream" };
  }

  /** Platform reviewers may view only evidence attached to a pending or reviewed plan request. */
  async locateSubscriptionPlanRequestEvidence(headers: IncomingHttpHeaders, requestId: string) {
    await requirePlatformAdmin(headers);
    const request = await prisma.platformSubscriptionPlanRequest.findUnique({
      where: { requestId },
      select: { tenantId: true, evidenceFileId: true },
    });
    if (!request?.evidenceFileId) throw new NotFoundException();
    const file = await withTenantTransaction(request.tenantId, (tx) => tx.recordsFileObject.findFirst({
      where: { tenantId: request.tenantId, fileId: request.evidenceFileId!, status: "ACTIVE" },
      select: { objectKey: true, filename: true, mediaType: true },
    }));
    if (!file) throw new NotFoundException();
    const root = storageRoot();
    const path = resolve(root, file.objectKey);
    if (path !== root && !path.startsWith(root + sep)) throw new NotFoundException();
    if (!(await stat(path).catch(() => null))) throw new NotFoundException();
    return { path, filename: file.filename, mediaType: file.mediaType ?? "application/octet-stream" };
  }
}
