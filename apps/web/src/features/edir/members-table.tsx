import { DirectoryTable, StatusBadge } from "../../components/ui";
import { personName } from "./workflow-state";
import { formatDate } from "../../components/ui/format";
import type { EdirContracts } from "../../../../../packages/contracts/src/index.ts";
export function MembersTable({
  members,
  onView,
  onEdit,
}: {
  members: EdirContracts.Membership[];
  onView: (member: EdirContracts.Membership) => void;
  onEdit?: (member: EdirContracts.Membership) => void;
}) {
  return (
    <DirectoryTable caption="Edir members">
      <thead>
        <tr>
          <th scope="col">Head of the household</th>
          <th scope="col">Index</th>
          <th scope="col">Joining date</th>
          <th scope="col">Status</th>
          {onEdit && <th scope="col">Action</th>}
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
            <td>{formatDate(member.joinDate)}</td>
            <td>
              <StatusBadge status={member.status} />
            </td>
            {onEdit && <td>
                <button
                  className="ui-button ui-button--ghost"
                  onClick={(event) => { event.stopPropagation(); onEdit(member); }}
                  aria-label={`Edit ${personName(member.person)}`}
                >
                  Edit
                </button>
            </td>}
          </tr>
        ))}
      </tbody>
    </DirectoryTable>
  );
}
