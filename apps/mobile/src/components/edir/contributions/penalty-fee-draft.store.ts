import { create } from "zustand";

export type PenaltyFeeDraftValues = {
  type: string;
  amount: string;
  reason: string;
  dueDate: string;
};

export type PenaltyFeeDraft = PenaltyFeeDraftValues & {
  membershipIds: string[];
};

export type ExistingPenaltyFeeMembersDraft = {
  batchId: string;
  membershipIds: string[];
};

type PenaltyFeeDraftStore = {
  draft: PenaltyFeeDraft | null;
  existingFeeDraft: ExistingPenaltyFeeMembersDraft | null;
  setDraft: (draft: PenaltyFeeDraft) => void;
  setDraftValues: (values: PenaltyFeeDraftValues) => void;
  setMembershipIds: (membershipIds: string[]) => void;
  setExistingFeeDraft: (draft: ExistingPenaltyFeeMembersDraft) => void;
  setExistingFeeMembershipIds: (membershipIds: string[]) => void;
  clearExistingFeeDraft: () => void;
  clearDraft: () => void;
};

export const usePenaltyFeeDraftStore = create<PenaltyFeeDraftStore>((set) => ({
  draft: null,
  existingFeeDraft: null,
  setDraft: (draft) => set({ draft }),
  setDraftValues: (values) =>
    set((state) => ({
      draft: state.draft ? { ...state.draft, ...values } : null,
    })),
  setMembershipIds: (membershipIds) =>
    set((state) => ({
      draft: state.draft ? { ...state.draft, membershipIds } : null,
    })),
  setExistingFeeDraft: (draft) => set({ existingFeeDraft: draft }),
  setExistingFeeMembershipIds: (membershipIds) =>
    set((state) => ({
      existingFeeDraft: state.existingFeeDraft
        ? { ...state.existingFeeDraft, membershipIds }
        : null,
    })),
  clearExistingFeeDraft: () => set({ existingFeeDraft: null }),
  clearDraft: () => set({ draft: null }),
}));
