import { DataTable, StatusBadge } from "../../components/ui";
import { personName } from "./workflow-state";
import { formatDate } from "../../components/ui/format";
import type { EdirContracts } from "../../../../../packages/contracts/src/index.ts";
export function MembersTable({
  members,
  onView,
}: {
  members: EdirContracts.Membership[];
  onView: (member: EdirContracts.Membership) => void;
}) {
  return (
    <DataTable caption="Edir members">
      <thead>
        <tr>
          <th scope="col">Member</th>
          <th scope="col">Member number</th>
          <th scope="col">Joining date</th>
          <th scope="col">Status</th>
          <th scope="col">Action</th>
        </tr>
      </thead>
      <tbody>
        {members.map((member) => (
          <tr key={member.membershipId}>
            <td>{personName(member.person)}</td>
            <td>{member.memberNumber}</td>
            <td>{formatDate(member.joinDate)}</td>
            <td>
              <StatusBadge status={member.status} />
            </td>
            <td>
              <button
                className="ui-button ui-button--ghost"
                onClick={() => onView(member)}
                aria-label={`View ${personName(member.person)}`}
              >
                View
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}
