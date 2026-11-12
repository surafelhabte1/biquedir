import type { PersonCandidate } from "../../../../../packages/contracts/src/platform/person.ts";
export interface MemberWorkflowState {
  step: "phone" | "search" | "create" | "registration";
  /** The number the officer typed, and what it turned out to be. */
  phone: string;
  resolvedUserId: string | null;
  resolvedName: string | null;
  person: PersonCandidate | null;
  candidates: PersonCandidate[];
  searched: boolean;
  hasMore: boolean;
  joinDate: string;
  role: "SECRETARY" | "COLLECTOR" | "CHAIRPERSON" | "MEMBER";
}
export const initialMemberWorkflow: MemberWorkflowState = {
  step: "phone",
  phone: "",
  resolvedUserId: null,
  resolvedName: null,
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
  | { type: "resolvedNew"; phone: string }
  | { type: "resolvedExisting"; phone: string; userId: string; name: string | null }
  | { type: "joinDate"; joinDate: string }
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
        step: "search",
        searched: true,
        candidates: event.candidates,
        hasMore: event.hasMore,
      };
    case "create":
      return { ...state, step: "create", person: null };
    case "resolvedNew":
      // No account for that number, so the officer fills in who they are.
      return { ...state, step: "create", phone: event.phone, resolvedUserId: null, person: null };
    case "resolvedExisting":
      // The account already exists; only the joining date is still needed.
      return { ...state, step: "registration", phone: event.phone,
        resolvedUserId: event.userId, resolvedName: event.name, person: null };
    case "joinDate":
      return { ...state, joinDate: event.joinDate };
    case "select":
      return { ...state, step: "registration", person: event.person, joinDate: event.joinDate ?? state.joinDate };
    case "role":
      return { ...state, role: event.role };
    case "back":
      return { ...state, step: state.candidates.length > 0 ? "search" : "phone", person: null, resolvedUserId: null, resolvedName: null };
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
}) {
  return (
    [person.givenName, person.fatherName, person.grandfatherName]
      .filter(Boolean)
      .join(" ")
  );
}
