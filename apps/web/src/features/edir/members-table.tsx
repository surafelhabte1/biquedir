"use client"; import { useT } from "../../i18n/client";

import { DirectoryTable, StatusBadge } from "../../components/ui";
import { personName } from "./workflow-state";
import { formatDate } from "../../components/ui/format";
import type { EdirContracts } from "../../../../../packages/contracts/src/index.ts";
const membershipRoleLabel: Record<EdirContracts.Membership["role"], string> = {
  SECRETARY: "Secretary",
  COLLECTOR: "Collector",
  CHAIRPERSON: "Chairperson",
  MEMBER: "Member",
};
export function MembersTable({
  members,
  onView,
}: {
  members: EdirContracts.Membership[];
  onView: (member: EdirContracts.Membership) => void;
}) { const t = useT();
  return (
    <DirectoryTable caption={t("Edir members")}>
      <thead>
        <tr>
          <th scope="col">{t("Head of the household")}</th>
          <th scope="col">{t("Index")}</th>
          <th scope="col">{t("Role")}</th>
          <th scope="col">{t("Joining date")}</th>
          <th scope="col">{t("Status")}</th>
        </tr>
      </thead>
      <tbody>
        {members.map((member) => (
          <tr
            key={member.membershipId}
            className="edir-member-row"
            role="button"
            tabIndex={0}
            aria-label={`View ${personName(member.person)} membership details`}
            onClick={() => onView(member)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onView(member);
              }
            }}
          >
            <td>{personName(member.person)}</td>
            <td>{member.memberNumber}</td>
            <td>{t(membershipRoleLabel[member.role])}</td>
            <td>{formatDate(member.joinDate, t.locale)}</td>
            <td>
              <StatusBadge status={member.status} />
            </td>
          </tr>
        ))}
      </tbody>
    </DirectoryTable>
  );
}
