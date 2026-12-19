import { createHash, randomUUID } from "node:crypto";
import { mkdir, stat, writeFile } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
  UnauthorizedException,
} from "@nestjs/common";
import { TenantContext } from "@biquedir/auth";
import {
  withTenantTransaction,
  type TenantTransaction,
} from "@biquedir/database";
import {
  AuthenticationRequiredError,
  resolveAuthenticatedTenantRequest,
} from "../identity-access/authenticated-request.js";
import { storageRoot, type UploadedFilePart } from "./files.service.js";

export const MAX_MEMBER_AVATAR_BYTES = 2 * 1024 * 1024;

const avatarExtensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const avatarAssociation = {
  domain: "PLATFORM",
  entityType: "MEMBER",
  purpose: "AVATAR",
} as const;

export function memberAvatarUri(
  userId: string,
  tenantId: string,
  fileId: string,
) {
  const [encodedUserId, encodedTenantId, encodedFileId] = [
    userId,
    tenantId,
    fileId,
  ].map(encodeURIComponent);
  return `/api/platform/avatars/${encodedUserId}/${encodedTenantId}/${encodedFileId}`;
}

export async function memberAvatarUris(
  tx: TenantTransaction,
  tenantId: string,
  userIds: readonly string[],
) {
  const uniqueUserIds = [...new Set(userIds)];
  const avatarUris = new Map<string, string>();
  if (!uniqueUserIds.length) return avatarUris;

  const accounts = await tx.platformUserAccount.findMany({
    where: { userId: { in: uniqueUserIds } },
    select: { userId: true, authUser: { select: { image: true } } },
  });
  for (const account of accounts) {
    const image = account.authUser?.image?.trim();
    if (image) avatarUris.set(account.userId, image);
  }
  const userIdsWithoutImage = uniqueUserIds.filter(
    (userId) => !avatarUris.has(userId),
  );
  if (!userIdsWithoutImage.length) return avatarUris;

  const associations = await tx.recordsFileAssociation.findMany({
    where: {
      tenantId,
      ...avatarAssociation,
      entityId: { in: userIdsWithoutImage },
      fileRef: { is: { status: "ACTIVE" } },
    },
    orderBy: [{ createdAt: "desc" }, { fileAssociationId: "desc" }],
    select: { entityId: true, fileId: true },
  });
  for (const association of associations) {
    if (!avatarUris.has(association.entityId)) {
      avatarUris.set(
        association.entityId,
        `/api/platform/tenants/${encodeURIComponent(tenantId)}/files/${encodeURIComponent(association.fileId)}`,
      );
    }
  }
  return avatarUris;
}

export async function saveMemberAvatar(
  tx: TenantTransaction,
  tenantId: string,
  actorUserId: string,
  memberUserId: string,
  file: UploadedFilePart | undefined,
) {
  if (!file || file.size <= 0) {
    throw new BadRequestException("Choose an image to upload.");
  }
  const extension = avatarExtensions[file.mimetype];
  if (!extension) {
    throw new UnsupportedMediaTypeException(
      "Upload a JPEG, PNG, or WebP image.",
    );
  }
  if (file.size > MAX_MEMBER_AVATAR_BYTES) {
    throw new PayloadTooLargeException("The avatar must be 2 MB or smaller.");
  }

  const objectKey = `${tenantId}/member-avatars/${randomUUID()}.${extension}`;
  const root = storageRoot();
  await mkdir(join(root, tenantId, "member-avatars"), { recursive: true });
  await writeFile(join(root, objectKey), file.buffer);

  const storedFile = await tx.recordsFileObject.create({
    data: {
      tenantId,
      objectKey,
      filename: file.originalname.slice(0, 255),
      mediaType: file.mimetype,
      byteSize: BigInt(file.size),
      sha256Hex: createHash("sha256").update(file.buffer).digest("hex"),
      status: "ACTIVE",
      createdByUserId: actorUserId,
    },
    select: { fileId: true },
  });

  await tx.recordsFileAssociation.deleteMany({
    where: {
      tenantId,
      ...avatarAssociation,
      entityId: memberUserId,
    },
  });
  await tx.recordsFileAssociation.create({
    data: {
      tenantId,
      fileId: storedFile.fileId,
      ...avatarAssociation,
      entityId: memberUserId,
    },
  });

  const avatarUri = memberAvatarUri(
    memberUserId,
    tenantId,
    storedFile.fileId,
  );
  const account = await tx.platformUserAccount.findUnique({
    where: { userId: memberUserId },
    select: { authUserId: true },
  });
  if (account?.authUserId) {
    await tx.authUser.update({
      where: { id: account.authUserId },
      data: { image: avatarUri },
    });
  }

  return { avatarUri };
}

const uuidPattern =
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function locateMemberAvatar(
  headers: Headers,
  viewerTenantId: string,
  memberUserId: string,
  sourceTenantId: string,
  fileId: string,
) {
  if (
    !uuidPattern.test(memberUserId) ||
    !uuidPattern.test(sourceTenantId) ||
    !uuidPattern.test(fileId)
  ) {
    throw new NotFoundException();
  }

  let viewerTenant: string;
  try {
    const context = await resolveAuthenticatedTenantRequest(
      headers,
      viewerTenantId,
    );
    viewerTenant = context.tenant.tenantId;
  } catch (error) {
    if (error instanceof AuthenticationRequiredError) {
      throw new UnauthorizedException();
    }
    if (error instanceof TenantContext.TenantContextResolutionError) {
      throw new ForbiddenException();
    }
    throw error;
  }

  const expectedImage = memberAvatarUri(
    memberUserId,
    sourceTenantId,
    fileId,
  );
  const memberVisibleInTenant = await withTenantTransaction(
    viewerTenant,
    async (tx) => {
      const [edirMembership, equbParticipation, familyRelationship, account] =
        await Promise.all([
          tx.edirMembership.findFirst({
            where: { tenantId: viewerTenant, userId: memberUserId },
            select: { edirMembershipId: true },
          }),
          tx.equbCycleParticipation.findFirst({
            where: { tenantId: viewerTenant, userId: memberUserId },
            select: { cycleParticipationId: true },
          }),
          tx.edirRelationship.findFirst({
            where: { tenantId: viewerTenant, relatedUserId: memberUserId },
            select: { edirRelationshipId: true },
          }),
          tx.platformUserAccount.findUnique({
            where: { userId: memberUserId },
            select: { authUser: { select: { image: true } } },
          }),
        ]);
      return Boolean(
        (edirMembership || equbParticipation || familyRelationship) &&
          account?.authUser?.image === expectedImage,
      );
    },
  );
  if (!memberVisibleInTenant) throw new NotFoundException();

  const association = await withTenantTransaction(sourceTenantId, (tx) =>
    tx.recordsFileAssociation.findFirst({
      where: {
        tenantId: sourceTenantId,
        fileId,
        ...avatarAssociation,
        entityId: memberUserId,
        fileRef: { is: { status: "ACTIVE" } },
      },
      select: {
        fileRef: {
          select: {
            tenantId: true,
            objectKey: true,
            filename: true,
            mediaType: true,
          },
        },
      },
    }),
  );
  if (!association || association.fileRef.tenantId !== sourceTenantId) {
    throw new NotFoundException();
  }

  const root = storageRoot();
  const path = resolve(root, association.fileRef.objectKey);
  if (path !== root && !path.startsWith(root + sep)) {
    throw new NotFoundException();
  }
  if (!(await stat(path).catch(() => null))) throw new NotFoundException();

  return {
    path,
    filename: association.fileRef.filename,
    mediaType: association.fileRef.mediaType ?? "application/octet-stream",
  };
}
