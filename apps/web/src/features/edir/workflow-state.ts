import type { PersonCandidate } from "../../../../../packages/contracts/src/platform/person.ts";
export interface MemberWorkflowState {
  step: "search" | "create" | "registration";
  person: PersonCandidate | null;
  candidates: PersonCandidate[];
  searched: boolean;
  hasMore: boolean;
  joinDate: string;
  role: "SECRETARY" | "COLLECTOR" | "CHAIRPERSON" | "MEMBER";
}
export const initialMemberWorkflow: MemberWorkflowState = {
  step: "search",
  person: null,
  candidates: [],
  searched: false,
  hasMore: false,
  joinDate: "",
  role: "MEMBER",
};
export type MemberWorkflowEvent =
  | { type: "searchResults"; candidates: PersonCandidate[]; hasMore: boolean }
  | { type: "create" }
  | { type: "select"; person: PersonCandidate; joinDate?: string }
  | { type: "role"; role: MemberWorkflowState["role"] }
  | { type: "back" };
export function memberWorkflow(
  state: MemberWorkflowState,
  event: MemberWorkflowEvent,
): MemberWorkflowState {
  switch (event.type) {
    case "searchResults":
      return {
        ...initialMemberWorkflow,
        searched: true,
        candidates: event.candidates,
        hasMore: event.hasMore,
      };
    case "create":
      return { ...state, step: "create", person: null };
    case "select":
      return { ...state, step: "registration", person: event.person, joinDate: event.joinDate ?? state.joinDate };
    case "role":
      return { ...state, role: event.role };
    case "back":
      return { ...state, step: "search", person: null };
  }
}
export function canStartRegistration(
  status: string | undefined,
  actions: { register: boolean; findPerson: boolean; createPerson: boolean },
) {
  return (
    status === "ACTIVE" &&
    actions.register &&
    (actions.findPerson || actions.createPerson)
  );
}
export function personName(person: {
  givenName: string;
  fatherName?: string | null;
  grandfatherName?: string | null;
  displayName?: string | null;
}) {
  return (
    person.displayName ??
    [person.givenName, person.fatherName, person.grandfatherName]
      .filter(Boolean)
      .join(" ")
  );
}
