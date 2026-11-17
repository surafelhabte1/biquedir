import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { EdirValidation, SharedValidation } from "@biquedir/validation";
import { Prisma } from "@biquedir/database";
import { randomUUID } from "node:crypto";
import { edirOperation, audit } from "../workspace/edir-operation.js";

function dateText(value: Date | null) { return value?.toISOString().slice(0, 10) ?? null; }
function personName(person: { givenName: string; fatherName: string | null; grandfatherName: string | null; displayName: string | null }) {
  return person.displayName || [person.givenName, person.fatherName, person.grandfatherName].filter(Boolean).join(" ");
}

export class EdirGovernanceService {
  meetings(headers: Headers, tenant: string, workspace: string) {
    return edirOperation(headers, tenant, "EDIR_MEETING_READ", workspace, async (tx, _actor, tenantId) => {
      const [members, meetings] = await Promise.all([
        tx.edirMembership.findMany({
          where: { tenantId, edirWorkspaceId: workspace, currentStatus: "ACTIVE" },
          orderBy: { memberNumber: "asc" },
          select: { edirMembershipId: true, memberNumber: true, personRef: { select: { givenName: true, fatherName: true, grandfatherName: true, displayName: true, phone: true } } },
        }),
        tx.edirMeeting.findMany({
          where: { tenantId, edirWorkspaceId: workspace },
          orderBy: [{ scheduledAt: "desc" }, { createdAt: "desc" }],
          include: { edirattendanceByEdirMeetingId: { include: { edirMembershipRef: { select: { edirMembershipId: true, memberNumber: true, personRef: { select: { givenName: true, fatherName: true, grandfatherName: true, displayName: true } } } } } } },
        }),
      ]);
      return {
        members: members.map((member) => ({ membershipId: member.edirMembershipId, memberNumber: member.memberNumber, name: personName(member.personRef), phone: member.personRef.phone })),
        meetings: meetings.map((meeting) => ({
          meetingId: meeting.edirMeetingId, title: meeting.title, meetingType: meeting.meetingType,
          scheduledAt: meeting.scheduledAt?.toISOString() ?? null, heldAt: meeting.heldAt?.toISOString() ?? null,
          location: meeting.location, agenda: meeting.agenda, notes: meeting.notes, status: meeting.status,
          attendance: meeting.edirattendanceByEdirMeetingId.map((row) => ({ membershipId: row.edirMembershipId, memberNumber: row.edirMembershipRef.memberNumber, memberName: personName(row.edirMembershipRef.personRef), status: row.attendanceStatus })),
        })),
      };
    });
  }

  governance(headers: Headers, tenant: string, workspace: string) {
    return edirOperation(headers, tenant, "EDIR_GOVERNANCE_READ", workspace, async (tx, _actor, tenantId) => {
      const [decisions, committees, officeHolders] = await Promise.all([
        tx.edirGovernanceDecision.findMany({ where: { tenantId, edirWorkspaceId: workspace }, orderBy: [{ effectiveDate: "desc" }, { createdAt: "desc" }], include: { edirMeetingRef: { select: { title: true } } } }),
        tx.edirCommittee.findMany({ where: { tenantId, edirWorkspaceId: workspace }, orderBy: [{ status: "asc" }, { name: "asc" }] }),
        tx.edirOfficeHolderAssignment.findMany({ where: { tenantId, edirWorkspaceId: workspace }, orderBy: [{ effectiveFrom: "desc" }, { officeCode: "asc" }], include: { edirMembershipRef: { select: { memberNumber: true, personRef: { select: { givenName: true, fatherName: true, grandfatherName: true, displayName: true } } } }, committeeRef: { select: { name: true } } } }),
      ]);
      return {
        decisions: decisions.map((decision) => ({ decisionId: decision.governanceDecisionId, meetingId: decision.edirMeetingId, meetingTitle: decision.edirMeetingRef?.title ?? null, decisionType: decision.decisionType, decisionText: decision.decisionText, effectiveDate: dateText(decision.effectiveDate), createdAt: decision.createdAt.toISOString() })),
        committees: committees.map((committee) => ({ committeeId: committee.committeeId, name: committee.name, status: committee.status, effectiveFrom: dateText(committee.effectiveFrom), effectiveTo: dateText(committee.effectiveTo) })),
        officeHolders: officeHolders.map((assignment) => ({ assignmentId: assignment.officeHolderAssignmentId, officeCode: assignment.officeCode, memberNumber: assignment.edirMembershipRef?.memberNumber ?? null, memberName: assignment.edirMembershipRef ? personName(assignment.edirMembershipRef.personRef) : "—", committeeId: assignment.committeeId, committeeName: assignment.committeeRef?.name ?? null, effectiveFrom: dateText(assignment.effectiveFrom), effectiveTo: dateText(assignment.effectiveTo) })),
      };
    });
  }

  schedule(headers: Headers, tenant: string, workspace: string, body: unknown) {
    return edirOperation(headers, tenant, "EDIR_MEETING_MANAGE", workspace, async (tx, actor, tenantId, now) => {
      const parsed = EdirValidation.MeetingSchedule.safeParse(body);
      if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? "Review the meeting details.");
      const scheduledAt = new Date(parsed.data.scheduledAt);
      if (scheduledAt <= now) throw new BadRequestException("Choose a future date and time for the meeting.");
      const meeting = await tx.edirMeeting.create({ data: {
        tenantId, edirWorkspaceId: workspace, title: parsed.data.title, meetingType: parsed.data.meetingType,
        scheduledAt, location: parsed.data.location || null, agenda: parsed.data.agenda || null, status: "SCHEDULED",
      } });
      let recipientsQueued = 0;
      if (parsed.data.notifyMembers) {
        const members = await tx.edirMembership.findMany({
          where: { tenantId, edirWorkspaceId: workspace, currentStatus: "ACTIVE", personRef: { is: { status: "ACTIVE", phone: { not: null } } } },
          select: { personId: true, personRef: { select: { phone: true } } },
        });
        const event = await tx.commsCommunicationEvent.create({ data: {
          tenantId, sourceDomain: "EDIR", sourceEntityType: "EDIR_MEETING", sourceEntityId: meeting.edirMeetingId,
          eventType: "EDIR_MEETING_SCHEDULED", subject: `EDIR meeting: ${meeting.title}`,
          contentPayload: { title: meeting.title, meetingType: meeting.meetingType, scheduledAt: meeting.scheduledAt!.toISOString(), location: meeting.location, agenda: meeting.agenda } as Prisma.InputJsonValue,
          status: "QUEUED", createdByUserId: actor,
        } });
        const snapshots = await tx.commsRecipientSnapshot.createManyAndReturn({
          data: members.filter((member) => member.personRef.phone).map((member) => ({ tenantId, communicationEventId: event.communicationEventId, personId: member.personId, addressValue: member.personRef.phone!, recipientRoleContext: "EDIR_MEMBER" })),
          select: { recipientSnapshotId: true },
        });
        if (snapshots.length) await tx.commsDeliveryAttempt.createMany({ data: snapshots.map(({ recipientSnapshotId }) => ({ tenantId, recipientSnapshotId, channel: "SMS", status: "QUEUED" })) });
        recipientsQueued = snapshots.length;
      }
      await audit(tx, tenantId, actor, "EDIR_MEETING", meeting.edirMeetingId, "EDIR_MEETING_SCHEDULED");
      return { meetingId: meeting.edirMeetingId, status: meeting.status, recipientsQueued };
    });
  }

  closeMeeting(headers: Headers, tenant: string, workspace: string, meetingId: string) {
    return edirOperation(headers, tenant, "EDIR_MEETING_MANAGE", workspace, async (tx, actor, tenantId) => {
      if (!SharedValidation.UuidSchema.safeParse(meetingId).success) throw new BadRequestException();
      const meeting = await tx.edirMeeting.findFirst({
        where: { tenantId, edirWorkspaceId: workspace, edirMeetingId: meetingId },
      });
      if (!meeting) throw new NotFoundException("Meeting not found in this EDIR.");
      if (meeting.status === "CLOSED") throw new ConflictException("This meeting is already closed.");

      await tx.edirMeeting.update({
        where: { edirMeetingId: meetingId },
        data: { status: "CLOSED" },
      });
      await audit(tx, tenantId, actor, "EDIR_MEETING", meetingId, "EDIR_MEETING_CLOSED");
      return { meetingId, status: "CLOSED" };
    });
  }

  recordAttendance(headers: Headers, tenant: string, workspace: string, meetingId: string, body: unknown) {
    return edirOperation(headers, tenant, "EDIR_MEETING_MANAGE", workspace, async (tx, actor, tenantId, now) => {
      if (!SharedValidation.UuidSchema.safeParse(meetingId).success) throw new BadRequestException();
      const parsed = EdirValidation.MeetingAttendance.safeParse(body);
      if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? "Select attendance for at least one member.");
      const meeting = await tx.edirMeeting.findFirst({ where: { tenantId, edirWorkspaceId: workspace, edirMeetingId: meetingId } });
      if (!meeting) throw new NotFoundException("Meeting not found in this EDIR.");
      if (meeting.status === "CLOSED") throw new ConflictException("Attendance cannot be changed after the meeting is closed.");
      const members = await tx.edirMembership.findMany({ where: { tenantId, edirWorkspaceId: workspace, currentStatus: "ACTIVE", edirMembershipId: { in: parsed.data.attendance.map((row) => row.membershipId) } }, select: { edirMembershipId: true } });
      if (members.length !== parsed.data.attendance.length) throw new NotFoundException("One or more members are not active in this EDIR.");
      for (const entry of parsed.data.attendance) {
        const previous = await tx.edirAttendance.findFirst({ where: { tenantId, edirMeetingId: meetingId, edirMembershipId: entry.membershipId }, select: { edirAttendanceId: true } });
        if (previous) await tx.edirAttendance.update({ where: { edirAttendanceId: previous.edirAttendanceId }, data: { attendanceStatus: entry.status, recordedAt: now } });
        else await tx.edirAttendance.create({ data: { tenantId, edirMeetingId: meetingId, edirMembershipId: entry.membershipId, attendanceStatus: entry.status, recordedAt: now } });
      }
      await tx.edirMeeting.update({ where: { edirMeetingId: meetingId }, data: { status: "HELD", heldAt: parsed.data.heldAt ? new Date(parsed.data.heldAt) : now } });
      await audit(tx, tenantId, actor, "EDIR_MEETING", meetingId, "EDIR_MEETING_ATTENDANCE_RECORDED");
      return { meetingId, recordedCount: parsed.data.attendance.length, status: "HELD" };
    });
  }

  createDecision(headers: Headers, tenant: string, workspace: string, body: unknown) {
    return edirOperation(headers, tenant, "EDIR_GOVERNANCE_MANAGE", workspace, async (tx, actor, tenantId) => {
      const parsed = EdirValidation.GovernanceDecisionCreate.safeParse(body);
      if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? "Review the decision details.");
      if (parsed.data.meetingId && !await tx.edirMeeting.findFirst({ where: { tenantId, edirWorkspaceId: workspace, edirMeetingId: parsed.data.meetingId } })) throw new NotFoundException("The selected meeting is unavailable in this EDIR.");
      const decision = await tx.edirGovernanceDecision.create({ data: { tenantId, edirWorkspaceId: workspace, edirMeetingId: parsed.data.meetingId ?? null, decisionType: parsed.data.decisionType, decisionText: parsed.data.decisionText, effectiveDate: parsed.data.effectiveDate ? new Date(`${parsed.data.effectiveDate}T00:00:00.000Z`) : null, recordedByUserId: actor } });
      await audit(tx, tenantId, actor, "EDIR_GOVERNANCE_DECISION", decision.governanceDecisionId, "EDIR_GOVERNANCE_DECISION_RECORDED");
      return { decisionId: decision.governanceDecisionId };
    });
  }

  createCommittee(headers: Headers, tenant: string, workspace: string, body: unknown) {
    return edirOperation(headers, tenant, "EDIR_GOVERNANCE_MANAGE", workspace, async (tx, actor, tenantId) => {
      const parsed = EdirValidation.CommitteeCreate.safeParse(body);
      if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? "Review the committee details.");
      const duplicate = await tx.edirCommittee.findFirst({ where: { tenantId, edirWorkspaceId: workspace, name: { equals: parsed.data.name, mode: "insensitive" }, status: "ACTIVE" }, select: { committeeId: true } });
      if (duplicate) throw new ConflictException("An active committee already uses this name.");
      const committee = await tx.edirCommittee.create({ data: { tenantId, edirWorkspaceId: workspace, name: parsed.data.name, effectiveFrom: new Date(`${parsed.data.effectiveFrom}T00:00:00.000Z`), status: "ACTIVE" } });
      await audit(tx, tenantId, actor, "EDIR_COMMITTEE", committee.committeeId, "EDIR_COMMITTEE_CREATED");
      return { committeeId: committee.committeeId };
    });
  }

  assignOfficeHolder(headers: Headers, tenant: string, workspace: string, body: unknown) {
    return edirOperation(headers, tenant, "EDIR_GOVERNANCE_MANAGE", workspace, async (tx, actor, tenantId) => {
      const parsed = EdirValidation.OfficeHolderAssign.safeParse(body);
      if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? "Review the office holder details.");
      const membership = await tx.edirMembership.findFirst({ where: { tenantId, edirWorkspaceId: workspace, edirMembershipId: parsed.data.membershipId, currentStatus: "ACTIVE" }, select: { personId: true } });
      if (!membership) throw new NotFoundException("Select an active member in this EDIR.");
      if (parsed.data.committeeId && !await tx.edirCommittee.findFirst({ where: { tenantId, edirWorkspaceId: workspace, committeeId: parsed.data.committeeId, status: "ACTIVE" }, select: { committeeId: true } })) throw new NotFoundException("The selected committee is unavailable.");
      await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspace}::uuid FOR UPDATE`;
      const overlapping = await tx.edirOfficeHolderAssignment.findFirst({ where: { tenantId, edirWorkspaceId: workspace, officeCode: { equals: parsed.data.officeCode, mode: "insensitive" }, OR: [{ effectiveTo: null }, { effectiveTo: { gte: new Date(`${parsed.data.effectiveFrom}T00:00:00.000Z`) } }] } });
      if (overlapping) throw new ConflictException("This office already has an assignment during that period. End the current assignment first.");
      const assignment = await tx.edirOfficeHolderAssignment.create({ data: { tenantId, edirWorkspaceId: workspace, committeeId: parsed.data.committeeId ?? null, officeCode: parsed.data.officeCode, edirMembershipId: parsed.data.membershipId, personId: membership.personId, effectiveFrom: new Date(`${parsed.data.effectiveFrom}T00:00:00.000Z`), appointedByUserId: actor } });
      await audit(tx, tenantId, actor, "EDIR_OFFICE_HOLDER", assignment.officeHolderAssignmentId, "EDIR_OFFICE_HOLDER_ASSIGNED");
      return { assignmentId: assignment.officeHolderAssignmentId };
    });
  }

  endOfficeHolder(headers: Headers, tenant: string, workspace: string, assignmentId: string, body: unknown) {
    return edirOperation(headers, tenant, "EDIR_GOVERNANCE_MANAGE", workspace, async (tx, actor, tenantId) => {
      const parsed = EdirValidation.OfficeHolderEnd.safeParse(body);
      if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? "Choose an end date.");
      if (!SharedValidation.UuidSchema.safeParse(assignmentId).success) throw new BadRequestException();
      const assignment = await tx.edirOfficeHolderAssignment.findFirst({ where: { tenantId, edirWorkspaceId: workspace, officeHolderAssignmentId: assignmentId } });
      if (!assignment) throw new NotFoundException("Office holder assignment not found.");
      const effectiveTo = new Date(`${parsed.data.effectiveTo}T00:00:00.000Z`);
      if (effectiveTo < assignment.effectiveFrom) throw new BadRequestException("The end date cannot be before the appointment date.");
      if (assignment.effectiveTo) throw new ConflictException("This office holder assignment has already ended.");
      await tx.edirOfficeHolderAssignment.update({ where: { officeHolderAssignmentId: assignmentId }, data: { effectiveTo } });
      await audit(tx, tenantId, actor, "EDIR_OFFICE_HOLDER", assignmentId, "EDIR_OFFICE_HOLDER_ENDED");
      return { assignmentId, effectiveTo: parsed.data.effectiveTo };
    });
  }
}
