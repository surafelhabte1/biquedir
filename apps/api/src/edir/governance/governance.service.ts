import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { EdirValidation, SharedValidation } from "@biquedir/validation";
import { Prisma, type TenantTransaction } from "@biquedir/database";
import { randomUUID } from "node:crypto";
import {
  edirOperation,
  audit,
  ownedWorkspace,
} from "../workspace/edir-operation.js";
import { currentEdirFinancialAmountSettings } from "../settings/financial-amount-settings.service.js";
import { queueEdirSms } from "../../platform/subscription-plans/entitlements.js";
import { createInAppNotifications } from "../../platform/notifications/in-app.js";
import { householdAccountId } from "../household-access.js";
import { renderSmsTemplate } from "../../comms/emit-sms.js";
import { memberAvatarUris } from "../../platform/files/member-avatar.js";

function dateText(value: Date | null) {
  return value?.toISOString().slice(0, 10) ?? null;
}
function personName(person: {
  givenName: string;
  fatherName: string | null;
  grandfatherName: string | null;
}) {
  return [person.givenName, person.fatherName, person.grandfatherName]
    .filter(Boolean)
    .join(" ");
}


const meetingInviteeSelect = {
  edirMembershipId: true,
  userId: true,
  currentHeadUserId: true,
  memberNumber: true,
  memberRole: true,
  userRef: { select: { givenName: true, fatherName: true, grandfatherName: true, accountStatus: true, phone: true } },
  currentHeadUserRef: { select: { accountStatus: true, phone: true } },
} satisfies Prisma.EdirMembershipSelect;
type MeetingInvitee = Prisma.EdirMembershipGetPayload<{ select: typeof meetingInviteeSelect }>;

/**
 * Invite messages for a meeting: an SMS to each invited household's current head
 * with a phone (within the plan's SMS allowance; any over it are recorded as not
 * sent) and an in-app notification to each with an active account.
 * Returns the number of SMS queued.
 */
async function notifyMeetingInvitees(
  tx: TenantTransaction,
  tenantId: string,
  workspace: string,
  actor: string,
  meeting: { edirMeetingId: string; title: string; meetingType: string; scheduledAt: Date | null; location: string | null; agenda: string | null },
  members: MeetingInvitee[],
) {
  // Messages go to each household's current head (a successor, once named).
  const headOf = (member: MeetingInvitee) => (member.currentHeadUserId ? member.currentHeadUserRef : member.userRef);
  const recipients = members.filter((member) => headOf(member)?.accountStatus === "ACTIVE" && headOf(member)?.phone);
  const whenLabel = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Addis_Ababa" }).format(meeting.scheduledAt!);
  const fallbackMessage = `EDIR meeting "${meeting.title}" is scheduled for ${whenLabel}${meeting.location ? ` at ${meeting.location}` : ""}.`;
  const message = await renderSmsTemplate(tx, "EDIR_MEETING_SCHEDULED", fallbackMessage, { title: meeting.title, scheduledDate: whenLabel });
  const event = await tx.commsCommunicationEvent.create({
    data: {
      tenantId,
      sourceDomain: "EDIR",
      sourceEntityType: "EDIR_MEETING",
      sourceEntityId: meeting.edirMeetingId,
      eventType: "EDIR_MEETING_SCHEDULED",
      subject: `EDIR meeting: ${meeting.title}`,
      contentPayload: {
        message,
        title: meeting.title,
        meetingType: meeting.meetingType,
        scheduledAt: meeting.scheduledAt!.toISOString(),
        location: meeting.location,
        agenda: meeting.agenda,
      } as Prisma.InputJsonValue,
      status: "QUEUED",
      createdByUserId: actor,
    },
  });
  const snapshots = await tx.commsRecipientSnapshot.createManyAndReturn({
    data: recipients.map((member) => ({
      tenantId,
      communicationEventId: event.communicationEventId,
      userId: householdAccountId(member),
      addressValue: headOf(member)!.phone!,
      recipientRoleContext: "EDIR_MEMBER",
    })),
    select: { recipientSnapshotId: true },
  });
  const sms = await queueEdirSms(tx, tenantId, workspace, snapshots.map(({ recipientSnapshotId }) => recipientSnapshotId));
  // In-app: every invited member with an active account, phone or not.
  await createInAppNotifications(tx, {
    tenantId,
    workspaceId: workspace,
    communicationEventId: event.communicationEventId,
    eventType: "EDIR_MEETING_SCHEDULED",
    userIds: members.filter((member) => headOf(member)?.accountStatus === "ACTIVE").map(householdAccountId),
    payload: { meetingId: meeting.edirMeetingId, title: meeting.title, meetingType: meeting.meetingType, scheduledAt: meeting.scheduledAt!.toISOString(), location: meeting.location },
  });
  return sms.queued;
}

export class EdirGovernanceService {
  meetings(headers: Headers, tenant: string, workspace: string) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_MEETING_READ",
      workspace,
      async (tx, _actor, tenantId) => {
        const workspaceRow = await ownedWorkspace(tx, tenantId, workspace);
        const [members, meetings] = await Promise.all([
          tx.edirMembership.findMany({
            where: {
              tenantId,
              edirWorkspaceId: workspace,
              currentStatus: "ACTIVE",
            },
            orderBy: { memberNumber: "asc" },
            select: {
              edirMembershipId: true,
              userId: true,
              memberNumber: true,
              memberRole: true,
              userRef: {
                select: {
                  givenName: true,
                  fatherName: true,
                  grandfatherName: true,
                  phone: true,
                },
              },
            },
          }),
          tx.edirMeeting.findMany({
            where: { tenantId, edirWorkspaceId: workspace },
            orderBy: [{ createdAt: "desc" }, { scheduledAt: "desc" }],
            include: {
              edirattendanceByEdirMeetingId: {
                include: {
                  edirMembershipRef: {
                    select: {
                      edirMembershipId: true,
                      userId: true,
                      memberNumber: true,
                      userRef: {
                        select: {
                          givenName: true,
                          fatherName: true,
                          grandfatherName: true,
                        },
                      },
                    },
                  },
                },
              },
            },
          }),
        ]);
        const avatarUris = await memberAvatarUris(tx, tenantId, [
          ...members.map((member) => member.userId),
          ...meetings.flatMap((meeting) =>
            meeting.edirattendanceByEdirMeetingId.map(
              (row) => row.edirMembershipRef.userId,
            ),
          ),
        ]);
        return {
          amountSettings: currentEdirFinancialAmountSettings(
            workspaceRow.profileJson,
          ),
          members: members.map((member) => ({
            membershipId: member.edirMembershipId,
            memberNumber: member.memberNumber,
            name: personName(member.userRef),
            phone: member.userRef.phone,
            role: member.memberRole,
            avatarUri: avatarUris.get(member.userId) ?? null,
          })),
          meetings: meetings.map((meeting) => ({
            meetingId: meeting.edirMeetingId,
            title: meeting.title,
            meetingType: meeting.meetingType,
            scheduledAt: meeting.scheduledAt?.toISOString() ?? null,
            heldAt: meeting.heldAt?.toISOString() ?? null,
            location: meeting.location,
            agenda: meeting.agenda,
            notes: meeting.notes,
            status: meeting.status,
            attendance: meeting.edirattendanceByEdirMeetingId.map((row) => ({
              membershipId: row.edirMembershipId,
              memberNumber: row.edirMembershipRef.memberNumber,
              memberName: personName(row.edirMembershipRef.userRef),
              status: row.attendanceStatus,
              avatarUri:
                avatarUris.get(row.edirMembershipRef.userId) ?? null,
            })),
          })),
        };
      },
    );
  }

  governance(headers: Headers, tenant: string, workspace: string) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_GOVERNANCE_READ",
      workspace,
      async (tx, _actor, tenantId) => {
        const [decisions, committees, officeHolders] = await Promise.all([
          tx.edirGovernanceDecision.findMany({
            where: { tenantId, edirWorkspaceId: workspace },
            orderBy: [{ effectiveDate: "desc" }, { createdAt: "desc" }],
            include: { edirMeetingRef: { select: { title: true } } },
          }),
          tx.edirCommittee.findMany({
            where: { tenantId, edirWorkspaceId: workspace },
            orderBy: [{ status: "asc" }, { name: "asc" }],
          }),
          tx.edirOfficeHolderAssignment.findMany({
            where: { tenantId, edirWorkspaceId: workspace },
            orderBy: [{ effectiveFrom: "desc" }, { officeCode: "asc" }],
            include: {
              edirMembershipRef: {
                select: {
                  memberNumber: true,
                  userRef: {
                    select: {
                      givenName: true,
                      fatherName: true,
                      grandfatherName: true,
                    },
                  },
                },
              },
              committeeRef: { select: { name: true } },
            },
          }),
        ]);
        return {
          decisions: decisions.map((decision) => ({
            decisionId: decision.governanceDecisionId,
            meetingId: decision.edirMeetingId,
            meetingTitle: decision.edirMeetingRef?.title ?? null,
            decisionType: decision.decisionType,
            decisionText: decision.decisionText,
            effectiveDate: dateText(decision.effectiveDate),
            createdAt: decision.createdAt.toISOString(),
          })),
          committees: committees.map((committee) => ({
            committeeId: committee.committeeId,
            name: committee.name,
            status: committee.status,
            effectiveFrom: dateText(committee.effectiveFrom),
            effectiveTo: dateText(committee.effectiveTo),
          })),
          officeHolders: officeHolders.map((assignment) => ({
            assignmentId: assignment.officeHolderAssignmentId,
            officeCode: assignment.officeCode,
            membershipId: assignment.edirMembershipId,
            memberNumber: assignment.edirMembershipRef?.memberNumber ?? null,
            memberName: assignment.edirMembershipRef
              ? personName(assignment.edirMembershipRef.userRef)
              : "-",
            committeeId: assignment.committeeId,
            committeeName: assignment.committeeRef?.name ?? null,
            effectiveFrom: dateText(assignment.effectiveFrom),
            effectiveTo: dateText(assignment.effectiveTo),
          })),
        };
      },
    );
  }

  committeeDetails(
    headers: Headers,
    tenant: string,
    workspace: string,
    committeeId: string,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_GOVERNANCE_READ",
      workspace,
      async (tx, _actor, tenantId) => {
        if (!SharedValidation.UuidSchema.safeParse(committeeId).success)
          throw new BadRequestException();
        const committee = await tx.edirCommittee.findFirst({
          where: { tenantId, edirWorkspaceId: workspace, committeeId },
          include: {
            committeeMembers: {
              orderBy: { createdAt: "asc" },
              include: {
                edirMembershipRef: {
                  select: {
                    edirMembershipId: true,
                    currentStatus: true,
                    memberNumber: true,
                    userId: true,
                    userRef: {
                      select: {
                        givenName: true,
                        fatherName: true,
                        grandfatherName: true,
                      },
                    },
                  },
                },
              },
            },
          },
        });
        if (!committee)
          throw new NotFoundException("Committee not found in this EDIR.");
        const avatarUris = await memberAvatarUris(
          tx,
          tenantId,
          committee.committeeMembers.map(
            ({ edirMembershipRef }) => edirMembershipRef.userId,
          ),
        );
        return {
          committeeId: committee.committeeId,
          name: committee.name,
          status: committee.status,
          effectiveFrom: dateText(committee.effectiveFrom),
          effectiveTo: dateText(committee.effectiveTo),
          members: committee.committeeMembers
            .map(({ edirMembershipRef }) => ({
              membershipId: edirMembershipRef.edirMembershipId,
              memberNumber: edirMembershipRef.memberNumber,
              memberName: personName(edirMembershipRef.userRef),
              status: edirMembershipRef.currentStatus,
              avatarUri: avatarUris.get(edirMembershipRef.userId) ?? null,
            }))
            .sort((left, right) =>
              left.memberNumber.localeCompare(right.memberNumber, undefined, {
                numeric: true,
              }),
            ),
        };
      },
    );
  }

  /** Invite more members to a scheduled meeting, before it starts. They get the same SMS and in-app invitation. */
  addMeetingMembers(headers: Headers, tenant: string, workspace: string, meetingId: string, body: unknown) {
    return edirOperation(headers, tenant, "EDIR_MEETING_MANAGE", workspace, async (tx, actor, tenantId, now) => {
      if (!SharedValidation.UuidSchema.safeParse(meetingId).success) throw new NotFoundException("The selected meeting is unavailable.");
      const parsed = EdirValidation.MeetingAddMembers.safeParse(body);
      if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? "Select the members to add.");
      const ids = parsed.data.membershipIds;
      await tx.$queryRaw`SELECT edir_meeting_id FROM edir.meeting WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND edir_meeting_id=${meetingId}::uuid FOR UPDATE`;
      const meeting = await tx.edirMeeting.findFirst({ where: { tenantId, edirWorkspaceId: workspace, edirMeetingId: meetingId } });
      if (!meeting) throw new NotFoundException("The selected meeting is unavailable.");
      if (meeting.status !== "SCHEDULED" || !meeting.scheduledAt || meeting.scheduledAt <= now)
        throw new ConflictException("Members can only be added before the meeting starts.");
      const alreadyInvited = await tx.edirAttendance.count({ where: { tenantId, edirMeetingId: meetingId, edirMembershipId: { in: ids } } });
      if (alreadyInvited) throw new ConflictException("One or more selected members are already invited to this meeting.");
      const members = await tx.edirMembership.findMany({
        where: { tenantId, edirWorkspaceId: workspace, currentStatus: "ACTIVE", edirMembershipId: { in: ids } },
        select: meetingInviteeSelect,
      });
      if (members.length !== ids.length) throw new BadRequestException("One or more selected members are not active in this EDIR.");
      await tx.edirAttendance.createMany({
        data: members.map((member) => ({ tenantId, edirMeetingId: meetingId, edirMembershipId: member.edirMembershipId, attendanceStatus: "INVITED", recordedAt: now })),
      });
      const recipientsQueued = await notifyMeetingInvitees(tx, tenantId, workspace, actor, meeting, members);
      const memberLabel = (member: MeetingInvitee) => `#${member.memberNumber} ${[member.userRef.givenName, member.userRef.fatherName, member.userRef.grandfatherName].filter(Boolean).join(" ")}`;
      await audit(tx, tenantId, actor, "EDIR_MEETING", meetingId, "EDIR_MEETING_MEMBERS_ADDED", {
        after: {
          Meeting: meeting.title,
          "Members added": members.length,
          Members: members.slice(0, 50).map(memberLabel).join(", ") + (members.length > 50 ? ` and ${members.length - 50} more` : ""),
          "SMS queued": recipientsQueued,
        },
      });
      return { meetingId, addedCount: members.length, recipientsQueued };
    });
  }

  updateMeetingMembers(
    headers: Headers,
    tenant: string,
    workspace: string,
    meetingId: string,
    body: unknown,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_MEETING_MANAGE",
      workspace,
      async (tx, actor, tenantId, now) => {
        if (!SharedValidation.UuidSchema.safeParse(meetingId).success)
          throw new NotFoundException(
            "The selected meeting is unavailable.",
          );
        const parsed = EdirValidation.MeetingMembersUpdate.safeParse(body);
        if (!parsed.success)
          throw new BadRequestException(
            parsed.error.issues[0]?.message ??
              "Review the selected meeting members.",
          );

        await tx.$queryRaw`SELECT edir_meeting_id FROM edir.meeting WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND edir_meeting_id=${meetingId}::uuid FOR UPDATE`;
        const meeting = await tx.edirMeeting.findFirst({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            edirMeetingId: meetingId,
          },
        });
        if (!meeting)
          throw new NotFoundException(
            "The selected meeting is unavailable.",
          );
        if (
          meeting.status !== "SCHEDULED" ||
          !meeting.scheduledAt ||
          meeting.scheduledAt <= now
        )
          throw new ConflictException(
            "Members can only be changed before the meeting starts.",
          );

        const currentAttendance = await tx.edirAttendance.findMany({
          where: { tenantId, edirMeetingId: meetingId },
          select: {
            edirMembershipId: true,
            edirMembershipRef: {
              select: {
                memberNumber: true,
                userRef: {
                  select: {
                    givenName: true,
                    fatherName: true,
                    grandfatherName: true,
                  },
                },
              },
            },
          },
        });
        const selectedIds = new Set(parsed.data.membershipIds);
        const currentIds = new Set(
          currentAttendance.map((row) => row.edirMembershipId),
        );
        const addedIds = parsed.data.membershipIds.filter(
          (membershipId) => !currentIds.has(membershipId),
        );
        const removedAttendance = currentAttendance.filter(
          (row) => !selectedIds.has(row.edirMembershipId),
        );

        const members = addedIds.length
          ? await tx.edirMembership.findMany({
              where: {
                tenantId,
                edirWorkspaceId: workspace,
                currentStatus: "ACTIVE",
                edirMembershipId: { in: addedIds },
              },
              select: meetingInviteeSelect,
            })
          : [];
        if (members.length !== addedIds.length)
          throw new BadRequestException(
            "One or more selected members are not active in this EDIR.",
          );

        if (members.length) {
          await tx.edirAttendance.createMany({
            data: members.map((member) => ({
              tenantId,
              edirMeetingId: meetingId,
              edirMembershipId: member.edirMembershipId,
              attendanceStatus: "INVITED",
              recordedAt: now,
            })),
          });
        }
        if (removedAttendance.length) {
          await tx.edirAttendance.deleteMany({
            where: {
              tenantId,
              edirMeetingId: meetingId,
              edirMembershipId: {
                in: removedAttendance.map((row) => row.edirMembershipId),
              },
            },
          });
        }

        const recipientsQueued = members.length
          ? await notifyMeetingInvitees(
              tx,
              tenantId,
              workspace,
              actor,
              meeting,
              members,
            )
          : 0;
        if (members.length || removedAttendance.length) {
          const label = (
            memberNumber: string,
            person: {
              givenName: string;
              fatherName: string | null;
              grandfatherName: string | null;
            },
          ) => `#${memberNumber} ${personName(person)}`;
          const labels = (values: string[]) =>
            values.slice(0, 50).join(", ") +
            (values.length > 50
              ? ` and ${values.length - 50} more`
              : "");
          await audit(
            tx,
            tenantId,
            actor,
            "EDIR_MEETING",
            meetingId,
            "EDIR_MEETING_MEMBERS_UPDATED",
            {
              after: {
                Meeting: meeting.title,
                "Members added": members.length,
                "Added members": labels(
                  members.map((member) =>
                    label(member.memberNumber, member.userRef),
                  ),
                ),
                "Members removed": removedAttendance.length,
                "Removed members": labels(
                  removedAttendance.map((row) =>
                    label(
                      row.edirMembershipRef.memberNumber,
                      row.edirMembershipRef.userRef,
                    ),
                  ),
                ),
                "SMS queued": recipientsQueued,
              },
            },
          );
        }

        return {
          meetingId,
          addedCount: members.length,
          removedCount: removedAttendance.length,
          recipientsQueued,
        };
      },
    );
  }

  schedule(headers: Headers, tenant: string, workspace: string, body: unknown) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_MEETING_MANAGE",
      workspace,
      async (tx, actor, tenantId, now) => {
        const parsed = EdirValidation.MeetingSchedule.safeParse(body);
        if (!parsed.success)
          throw new BadRequestException(
            parsed.error.issues[0]?.message ?? "Review the meeting details.",
          );
        const scheduledAt = new Date(parsed.data.scheduledAt);
        if (scheduledAt <= now)
          throw new BadRequestException(
            "Choose a future date and time for the meeting.",
          );
        const selectedMembers = await tx.edirMembership.findMany({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            currentStatus: "ACTIVE",
            edirMembershipId: { in: parsed.data.membershipIds },
          },
          select: meetingInviteeSelect,
        });
        if (selectedMembers.length !== parsed.data.membershipIds.length)
          throw new BadRequestException(
            "One or more selected members are not active in this EDIR.",
          );
        const meeting = await tx.edirMeeting.create({
          data: {
            tenantId,
            edirWorkspaceId: workspace,
            title: parsed.data.title,
            meetingType: parsed.data.meetingType,
            scheduledAt,
            location: parsed.data.location || null,
            agenda: parsed.data.agenda || null,
            status: "SCHEDULED",
          },
        });
        await tx.edirAttendance.createMany({
          data: selectedMembers.map((member) => ({
            tenantId,
            edirMeetingId: meeting.edirMeetingId,
            edirMembershipId: member.edirMembershipId,
            attendanceStatus: "INVITED",
            recordedAt: now,
          })),
        });
        let recipientsQueued = 0;
        if (parsed.data.notifyMembers) {
          recipientsQueued = await notifyMeetingInvitees(tx, tenantId, workspace, actor, meeting, selectedMembers);
        }
        await audit(
          tx,
          tenantId,
          actor,
          "EDIR_MEETING",
          meeting.edirMeetingId,
          "EDIR_MEETING_SCHEDULED",
          {
            title: meeting.title,
            meetingType: meeting.meetingType,
            scheduledAt: meeting.scheduledAt?.toISOString() ?? null,
            location: meeting.location,
            agenda: meeting.agenda,
          },
        );
        return {
          meetingId: meeting.edirMeetingId,
          status: meeting.status,
          recipientsQueued,
          invitedCount: selectedMembers.length,
        };
      },
    );
  }

  recordAttendance(
    headers: Headers,
    tenant: string,
    workspace: string,
    meetingId: string,
    body: unknown,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_MEETING_MANAGE",
      workspace,
      async (tx, actor, tenantId, now) => {
        if (!SharedValidation.UuidSchema.safeParse(meetingId).success)
          throw new BadRequestException();
        await tx.$queryRaw`SELECT edir_meeting_id FROM edir.meeting WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND edir_meeting_id=${meetingId}::uuid FOR UPDATE`;
        const parsed = EdirValidation.MeetingAttendance.safeParse(body);
        if (!parsed.success)
          throw new BadRequestException(
            parsed.error.issues[0]?.message ??
              "Select attendance for at least one member.",
          );
        const meeting = await tx.edirMeeting.findFirst({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            edirMeetingId: meetingId,
          },
        });
        if (!meeting)
          throw new NotFoundException("Meeting not found in this EDIR.");
        if (meeting.status === "CLOSED")
          throw new ConflictException("Attendance is closed for this meeting.");
        const invited = await tx.edirAttendance.findMany({
          where: { tenantId, edirMeetingId: meetingId },
          select: { edirMembershipId: true },
        });
        if (invited.length) {
          const invitedIds = new Set(
            invited.map((row) => row.edirMembershipId),
          );
          if (
            parsed.data.attendance.some(
              (entry) => !invitedIds.has(entry.membershipId),
            )
          )
            throw new BadRequestException(
              "Only members invited to this meeting can have attendance recorded.",
            );
        } else {
          const members = await tx.edirMembership.findMany({
            where: {
              tenantId,
              edirWorkspaceId: workspace,
              currentStatus: "ACTIVE",
              edirMembershipId: {
                in: parsed.data.attendance.map((row) => row.membershipId),
              },
            },
            select: { edirMembershipId: true },
          });
          if (members.length !== parsed.data.attendance.length)
            throw new NotFoundException(
              "One or more members are not active in this EDIR.",
            );
        }
        for (const entry of parsed.data.attendance) {
          const previous = await tx.edirAttendance.findFirst({
            where: {
              tenantId,
              edirMeetingId: meetingId,
              edirMembershipId: entry.membershipId,
            },
            select: { edirAttendanceId: true },
          });
          if (previous)
            await tx.edirAttendance.update({
              where: { edirAttendanceId: previous.edirAttendanceId },
              data: { attendanceStatus: entry.status, recordedAt: now },
            });
          else
            await tx.edirAttendance.create({
              data: {
                tenantId,
                edirMeetingId: meetingId,
                edirMembershipId: entry.membershipId,
                attendanceStatus: entry.status,
                recordedAt: now,
              },
            });
        }
        // Saving a subset must leave the remaining invitees intact and visibly pending.
        // Mark the meeting held only after every invited member has a final status.
        const attendanceAfterSave = await tx.edirAttendance.findMany({
          where: { tenantId, edirMeetingId: meetingId },
          select: { attendanceStatus: true },
        });
        const remainingCount = attendanceAfterSave.filter(
          (row) => row.attendanceStatus === "INVITED",
        ).length;
        if (remainingCount === 0) {
          await tx.edirMeeting.update({
            where: { edirMeetingId: meetingId },
            data: {
              status: "HELD",
              heldAt: parsed.data.heldAt
                ? new Date(parsed.data.heldAt)
                : (meeting.heldAt ?? now),
            },
          });
        }
        await audit(
          tx,
          tenantId,
          actor,
          "EDIR_MEETING",
          meetingId,
          "EDIR_MEETING_ATTENDANCE_RECORDED",
        );
        return {
          meetingId,
          recordedCount: parsed.data.attendance.length,
          remainingCount,
          status: remainingCount === 0 ? "HELD" : meeting.status,
        };
      },
    );
  }

  closeMeeting(
    headers: Headers,
    tenant: string,
    workspace: string,
    meetingId: string,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_MEETING_MANAGE",
      workspace,
      async (tx, actor, tenantId, now) => {
        if (!SharedValidation.UuidSchema.safeParse(meetingId).success)
          throw new BadRequestException();
        await tx.$queryRaw`SELECT edir_meeting_id FROM edir.meeting WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND edir_meeting_id=${meetingId}::uuid FOR UPDATE`;
        const meeting = await tx.edirMeeting.findFirst({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            edirMeetingId: meetingId,
          },
        });
        if (!meeting)
          throw new NotFoundException("Meeting not found in this EDIR.");
        if (meeting.status === "CLOSED") return { meetingId, status: "CLOSED" };
        const meetingAttendance = await tx.edirAttendance.findMany({
          where: { tenantId, edirMeetingId: meetingId },
          select: { attendanceStatus: true },
        });
        if (meetingAttendance.length) {
          if (
            meetingAttendance.some((row) => row.attendanceStatus === "INVITED")
          ) {
            throw new ConflictException(
              "Record an attendance status for every invited member before closing this meeting.",
            );
          }
        } else {
          const activeMembers = await tx.edirMembership.findMany({
            where: {
              tenantId,
              edirWorkspaceId: workspace,
              currentStatus: "ACTIVE",
            },
            select: { edirMembershipId: true },
          });
          if (activeMembers.length) {
            throw new ConflictException(
              "Record an attendance status for every active member before closing this meeting.",
            );
          }
        }
        await tx.edirMeeting.update({
          where: { edirMeetingId: meetingId },
          data: { status: "CLOSED", heldAt: meeting.heldAt ?? now },
        });
        await audit(
          tx,
          tenantId,
          actor,
          "EDIR_MEETING",
          meetingId,
          "EDIR_MEETING_CLOSED",
        );
        return { meetingId, status: "CLOSED" };
      },
    );
  }

  cancelMeeting(headers: Headers, tenant: string, workspace: string, meetingId: string) {
    return edirOperation(headers, tenant, "EDIR_MEETING_MANAGE", workspace, async (tx, actor, tenantId) => {
      const meeting = await tx.edirMeeting.findFirst({ where: { tenantId, edirWorkspaceId: workspace, edirMeetingId: meetingId } });
      if (!meeting) throw new NotFoundException("Meeting not found in this EDIR.");
      if (meeting.status !== "SCHEDULED") throw new ConflictException("Only scheduled meetings can be cancelled.");
      await tx.edirMeeting.update({ where: { edirMeetingId: meetingId }, data: { status: "CANCELLED" } });
      await audit(tx, tenantId, actor, "EDIR_MEETING", meetingId, "EDIR_MEETING_CANCELLED");
      return { meetingId, status: "CANCELLED" };
    });
  }

  createDecision(
    headers: Headers,
    tenant: string,
    workspace: string,
    body: unknown,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_GOVERNANCE_MANAGE",
      workspace,
      async (tx, actor, tenantId) => {
        const parsed = EdirValidation.GovernanceDecisionCreate.safeParse(body);
        if (!parsed.success)
          throw new BadRequestException(
            parsed.error.issues[0]?.message ?? "Review the decision details.",
          );
        if (parsed.data.meetingId) {
          await tx.$queryRaw`SELECT edir_meeting_id FROM edir.meeting WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND edir_meeting_id=${parsed.data.meetingId}::uuid FOR UPDATE`;
          const meeting = await tx.edirMeeting.findFirst({
            where: {
              tenantId,
              edirWorkspaceId: workspace,
              edirMeetingId: parsed.data.meetingId,
            },
          });
          if (!meeting)
            throw new NotFoundException(
              "The selected meeting is unavailable in this EDIR.",
            );
          if (meeting.status === "CLOSED")
            throw new ConflictException(
              "A decision cannot be recorded for a closed meeting.",
            );
        }
        if (parsed.data.meetingId && await tx.edirGovernanceDecision.findFirst({ where: { tenantId, edirWorkspaceId: workspace, edirMeetingId: parsed.data.meetingId } })) {
          throw new ConflictException("Only one decision can be recorded for a meeting.");
        }
        const decision = await tx.edirGovernanceDecision.create({
          data: {
            tenantId,
            edirWorkspaceId: workspace,
            edirMeetingId: parsed.data.meetingId ?? null,
            decisionType: parsed.data.decisionType,
            decisionText: parsed.data.decisionText,
            effectiveDate: parsed.data.effectiveDate
              ? new Date(`${parsed.data.effectiveDate}T00:00:00.000Z`)
              : null,
            recordedByUserId: actor,
          },
        });
        await audit(
          tx,
          tenantId,
          actor,
          "EDIR_GOVERNANCE_DECISION",
          decision.governanceDecisionId,
          "EDIR_GOVERNANCE_DECISION_RECORDED",
        );
        return { decisionId: decision.governanceDecisionId };
      },
    );
  }

  deleteDecision(headers: Headers, tenant: string, workspace: string, decisionId: string) {
    return edirOperation(headers, tenant, "EDIR_GOVERNANCE_MANAGE", workspace, async (tx, actor, tenantId) => {
      const decision = await tx.edirGovernanceDecision.findFirst({ where: { tenantId, edirWorkspaceId: workspace, governanceDecisionId: decisionId } });
      if (!decision) throw new NotFoundException("Decision not found in this EDIR.");
      if (decision.edirMeetingId) {
        await tx.$queryRaw`SELECT edir_meeting_id FROM edir.meeting WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND edir_meeting_id=${decision.edirMeetingId}::uuid FOR UPDATE`;
        const meeting = await tx.edirMeeting.findFirst({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            edirMeetingId: decision.edirMeetingId,
          },
        });
        if (meeting?.status === "CLOSED")
          throw new ConflictException(
            "A decision cannot be removed from a closed meeting.",
          );
      }
      await tx.edirGovernanceDecision.delete({ where: { governanceDecisionId: decisionId } });
      await audit(tx, tenantId, actor, "EDIR_GOVERNANCE_DECISION", decisionId, "EDIR_GOVERNANCE_DECISION_DELETED");
      return { decisionId };
    });
  }

  createCommittee(
    headers: Headers,
    tenant: string,
    workspace: string,
    body: unknown,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_GOVERNANCE_MANAGE",
      workspace,
      async (tx, actor, tenantId) => {
        const parsed = EdirValidation.CommitteeCreate.safeParse(body);
        if (!parsed.success)
          throw new BadRequestException(
            parsed.error.issues[0]?.message ?? "Review the committee details.",
          );
        const duplicate = await tx.edirCommittee.findFirst({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            name: { equals: parsed.data.name, mode: "insensitive" },
            status: "ACTIVE",
          },
          select: { committeeId: true },
        });
        if (duplicate)
          throw new ConflictException(
            "An active committee already uses this name.",
          );
        const committee = await tx.edirCommittee.create({
          data: {
            tenantId,
            edirWorkspaceId: workspace,
            name: parsed.data.name,
            effectiveFrom: new Date(
              `${parsed.data.effectiveFrom}T00:00:00.000Z`,
            ),
            status: "ACTIVE",
          },
        });
        await audit(
          tx,
          tenantId,
          actor,
          "EDIR_COMMITTEE",
          committee.committeeId,
          "EDIR_COMMITTEE_CREATED",
        );
        return { committeeId: committee.committeeId };
      },
    );
  }

  updateCommittee(
    headers: Headers,
    tenant: string,
    workspace: string,
    committeeId: string,
    body: unknown,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_GOVERNANCE_MANAGE",
      workspace,
      async (tx, actor, tenantId) => {
        if (!SharedValidation.UuidSchema.safeParse(committeeId).success)
          throw new BadRequestException();
        const parsed = EdirValidation.CommitteeUpdate.safeParse(body);
        if (!parsed.success)
          throw new BadRequestException(
            parsed.error.issues[0]?.message ?? "Review the committee details.",
          );
        const current = await tx.edirCommittee.findFirst({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            committeeId,
          },
        });
        if (!current)
          throw new NotFoundException("Committee not found in this EDIR.");
        const duplicate = await tx.edirCommittee.findFirst({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            committeeId: { not: committeeId },
            name: { equals: parsed.data.name, mode: "insensitive" },
            status: "ACTIVE",
          },
          select: { committeeId: true },
        });
        if (duplicate)
          throw new ConflictException(
            "An active committee already uses this name.",
          );
        await tx.edirCommittee.update({
          where: { committeeId },
          data: {
            name: parsed.data.name,
            effectiveFrom: new Date(
              `${parsed.data.effectiveFrom}T00:00:00.000Z`,
            ),
          },
        });
        await audit(
          tx,
          tenantId,
          actor,
          "EDIR_COMMITTEE",
          committeeId,
          "EDIR_COMMITTEE_UPDATED",
        );
        return { committeeId };
      },
    );
  }

  updateCommitteeMembers(
    headers: Headers,
    tenant: string,
    workspace: string,
    committeeId: string,
    body: unknown,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_GOVERNANCE_MANAGE",
      workspace,
      async (tx, actor, tenantId) => {
        if (!SharedValidation.UuidSchema.safeParse(committeeId).success)
          throw new BadRequestException();
        const parsed = EdirValidation.CommitteeMembersUpdate.safeParse(body);
        if (!parsed.success)
          throw new BadRequestException(
            parsed.error.issues[0]?.message ??
              "Review the committee member selection.",
          );
        const membershipIds = parsed.data.membershipIds;
        await tx.$queryRaw`SELECT committee_id FROM edir.committee WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND committee_id=${committeeId}::uuid FOR UPDATE`;
        const committee = await tx.edirCommittee.findFirst({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            committeeId,
          },
        });
        if (!committee)
          throw new NotFoundException("Committee not found in this EDIR.");
        const currentMemberships = await tx.edirCommitteeMember.findMany({
          where: { tenantId, edirWorkspaceId: workspace, committeeId },
          select: { edirMembershipId: true },
        });
        const currentMembershipIds = new Set(
          currentMemberships.map(({ edirMembershipId }) => edirMembershipId),
        );
        const requestedMemberships = membershipIds.length
          ? await tx.edirMembership.findMany({
              where: {
                tenantId,
                edirWorkspaceId: workspace,
                edirMembershipId: { in: membershipIds },
              },
              select: { edirMembershipId: true, currentStatus: true },
            })
          : [];
        if (requestedMemberships.length !== membershipIds.length)
          throw new BadRequestException(
            "One or more selected members are not in this EDIR.",
          );
        if (
          requestedMemberships.some(
            ({ edirMembershipId, currentStatus }) =>
              currentStatus !== "ACTIVE" &&
              !currentMembershipIds.has(edirMembershipId),
          )
        )
          throw new BadRequestException(
            "Only active members can be added to a committee.",
          );
        const requestedMembershipIds = new Set(membershipIds);
        const removedMembershipIds = [...currentMembershipIds].filter(
          (membershipId) => !requestedMembershipIds.has(membershipId),
        );
        const addedMembershipIds = membershipIds.filter(
          (membershipId) => !currentMembershipIds.has(membershipId),
        );
        if (removedMembershipIds.length) {
          await tx.edirCommitteeMember.deleteMany({
            where: {
              tenantId,
              edirWorkspaceId: workspace,
              committeeId,
              edirMembershipId: { in: removedMembershipIds },
            },
          });
        }
        if (addedMembershipIds.length) {
          await tx.edirCommitteeMember.createMany({
            data: addedMembershipIds.map((edirMembershipId) => ({
              tenantId,
              edirWorkspaceId: workspace,
              committeeId,
              edirMembershipId,
            })),
          });
        }
        await audit(
          tx,
          tenantId,
          actor,
          "EDIR_COMMITTEE",
          committeeId,
          "EDIR_COMMITTEE_MEMBERS_UPDATED",
          {
            addedCount: addedMembershipIds.length,
            removedCount: removedMembershipIds.length,
          },
        );
        return {
          committeeId,
          addedCount: addedMembershipIds.length,
          removedCount: removedMembershipIds.length,
        };
      },
    );
  }

  deleteCommittee(
    headers: Headers,
    tenant: string,
    workspace: string,
    committeeId: string,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_GOVERNANCE_MANAGE",
      workspace,
      async (tx, actor, tenantId) => {
        if (!SharedValidation.UuidSchema.safeParse(committeeId).success)
          throw new BadRequestException();
        await tx.$queryRaw`SELECT committee_id FROM edir.committee WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid AND committee_id=${committeeId}::uuid FOR UPDATE`;
        const committee = await tx.edirCommittee.findFirst({
          where: { tenantId, edirWorkspaceId: workspace, committeeId },
          select: { committeeId: true },
        });
        if (!committee)
          throw new NotFoundException("Committee not found in this EDIR.");
        await tx.edirOfficeHolderAssignment.updateMany({
          where: { tenantId, edirWorkspaceId: workspace, committeeId },
          data: { committeeId: null },
        });
        await tx.edirCommittee.delete({ where: { committeeId } });
        await audit(
          tx,
          tenantId,
          actor,
          "EDIR_COMMITTEE",
          committeeId,
          "EDIR_COMMITTEE_DELETED",
        );
        return { committeeId };
      },
    );
  }

  assignOfficeHolder(
    headers: Headers,
    tenant: string,
    workspace: string,
    body: unknown,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_GOVERNANCE_MANAGE",
      workspace,
      async (tx, actor, tenantId) => {
        const parsed = EdirValidation.OfficeHolderAssign.safeParse(body);
        if (!parsed.success)
          throw new BadRequestException(
            parsed.error.issues[0]?.message ??
              "Review the office holder details.",
          );
        const membership = await tx.edirMembership.findFirst({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            edirMembershipId: parsed.data.membershipId,
            currentStatus: "ACTIVE",
          },
          select: { userId: true, currentHeadUserId: true },
        });
        if (!membership)
          throw new NotFoundException("Select an active member in this EDIR.");
        if (
          parsed.data.committeeId &&
          !(await tx.edirCommittee.findFirst({
            where: {
              tenantId,
              edirWorkspaceId: workspace,
              committeeId: parsed.data.committeeId,
              status: "ACTIVE",
            },
            select: { committeeId: true },
          }))
        )
          throw new NotFoundException("The selected committee is unavailable.");
        await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid FOR UPDATE`;
        const overlapping = await tx.edirOfficeHolderAssignment.findFirst({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            officeCode: { equals: parsed.data.officeCode, mode: "insensitive" },
            OR: [
              { effectiveTo: null },
              {
                effectiveTo: {
                  gte: new Date(`${parsed.data.effectiveFrom}T00:00:00.000Z`),
                },
              },
            ],
          },
        });
        if (overlapping)
          throw new ConflictException(
            "This office already has an assignment during that period. End the current assignment first.",
          );
        const assignment = await tx.edirOfficeHolderAssignment.create({
          data: {
            tenantId,
            edirWorkspaceId: workspace,
            committeeId: parsed.data.committeeId ?? null,
            officeCode: parsed.data.officeCode,
            edirMembershipId: parsed.data.membershipId,
            userId: householdAccountId(membership),
            effectiveFrom: new Date(
              `${parsed.data.effectiveFrom}T00:00:00.000Z`,
            ),
            appointedByUserId: actor,
          },
        });
        await audit(
          tx,
          tenantId,
          actor,
          "EDIR_OFFICE_HOLDER",
          assignment.officeHolderAssignmentId,
          "EDIR_OFFICE_HOLDER_ASSIGNED",
        );
        return { assignmentId: assignment.officeHolderAssignmentId };
      },
    );
  }

  updateOfficeHolder(
    headers: Headers,
    tenant: string,
    workspace: string,
    assignmentId: string,
    body: unknown,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_GOVERNANCE_MANAGE",
      workspace,
      async (tx, actor, tenantId) => {
        if (!SharedValidation.UuidSchema.safeParse(assignmentId).success)
          throw new BadRequestException();
        const parsed = EdirValidation.OfficeHolderUpdate.safeParse(body);
        if (!parsed.success)
          throw new BadRequestException(
            parsed.error.issues[0]?.message ??
              "Review the office holder details.",
          );
        await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid FOR UPDATE`;
        const current = await tx.edirOfficeHolderAssignment.findFirst({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            officeHolderAssignmentId: assignmentId,
          },
        });
        if (!current)
          throw new NotFoundException("Office holder assignment not found.");
        if (current.effectiveTo)
          throw new ConflictException(
            "Ended office holder assignments cannot be updated.",
          );
        const nextMembershipId =
          parsed.data.membershipId ?? current.edirMembershipId;
        const membership = nextMembershipId
          ? await tx.edirMembership.findFirst({
              where: {
                tenantId,
                edirWorkspaceId: workspace,
                edirMembershipId: nextMembershipId,
                ...(nextMembershipId === current.edirMembershipId
                  ? {}
                  : { currentStatus: "ACTIVE" }),
              },
              select: { userId: true, currentHeadUserId: true },
            })
          : null;
        if (nextMembershipId && !membership)
          throw new NotFoundException("Select an active member in this EDIR.");
        const nextCommitteeId =
          parsed.data.committeeId === undefined
            ? current.committeeId
            : parsed.data.committeeId || null;
        if (
          nextCommitteeId &&
          nextCommitteeId !== current.committeeId &&
          !(await tx.edirCommittee.findFirst({
            where: {
              tenantId,
              edirWorkspaceId: workspace,
              committeeId: nextCommitteeId,
              status: "ACTIVE",
            },
            select: { committeeId: true },
          }))
        )
          throw new NotFoundException("The selected committee is unavailable.");
        const effectiveFrom = new Date(
          `${parsed.data.effectiveFrom}T00:00:00.000Z`,
        );
        const overlapping = await tx.edirOfficeHolderAssignment.findFirst({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            officeHolderAssignmentId: { not: assignmentId },
            officeCode: { equals: parsed.data.officeCode, mode: "insensitive" },
            OR: [
              { effectiveTo: null },
              { effectiveTo: { gte: effectiveFrom } },
            ],
          },
        });
        if (overlapping)
          throw new ConflictException(
            "This office already has an assignment during that period. End the current assignment first.",
          );
        await tx.edirOfficeHolderAssignment.update({
          where: { officeHolderAssignmentId: assignmentId },
          data: {
            committeeId: nextCommitteeId,
            officeCode: parsed.data.officeCode,
            edirMembershipId: nextMembershipId,
            userId: membership ? householdAccountId(membership) : current.userId,
            effectiveFrom,
          },
        });
        await audit(
          tx,
          tenantId,
          actor,
          "EDIR_OFFICE_HOLDER",
          assignmentId,
          "EDIR_OFFICE_HOLDER_UPDATED",
        );
        return { assignmentId };
      },
    );
  }

  endOfficeHolder(
    headers: Headers,
    tenant: string,
    workspace: string,
    assignmentId: string,
    body: unknown,
  ) {
    return edirOperation(
      headers,
      tenant,
      "EDIR_GOVERNANCE_MANAGE",
      workspace,
      async (tx, actor, tenantId) => {
        const parsed = EdirValidation.OfficeHolderEnd.safeParse(body);
        if (!parsed.success)
          throw new BadRequestException(
            parsed.error.issues[0]?.message ?? "Choose an end date.",
          );
        if (!SharedValidation.UuidSchema.safeParse(assignmentId).success)
          throw new BadRequestException();
        const assignment = await tx.edirOfficeHolderAssignment.findFirst({
          where: {
            tenantId,
            edirWorkspaceId: workspace,
            officeHolderAssignmentId: assignmentId,
          },
        });
        if (!assignment)
          throw new NotFoundException("Office holder assignment not found.");
        const effectiveTo = new Date(
          `${parsed.data.effectiveTo}T00:00:00.000Z`,
        );
        if (effectiveTo < assignment.effectiveFrom)
          throw new BadRequestException(
            "The end date cannot be before the appointment date.",
          );
        if (assignment.effectiveTo)
          throw new ConflictException(
            "This office holder assignment has already ended.",
          );
        await tx.edirOfficeHolderAssignment.update({
          where: { officeHolderAssignmentId: assignmentId },
          data: { effectiveTo },
        });
        await audit(
          tx,
          tenantId,
          actor,
          "EDIR_OFFICE_HOLDER",
          assignmentId,
          "EDIR_OFFICE_HOLDER_ENDED",
        );
        return { assignmentId, effectiveTo: parsed.data.effectiveTo };
      },
    );
  }
}
