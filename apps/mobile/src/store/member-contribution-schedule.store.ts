import { create } from "zustand";

type MemberContributionScheduleState = {
  dismissedScheduleKeys: string[];
  dismissSchedule: (key: string) => void;
};

export const useMemberContributionScheduleStore =
  create<MemberContributionScheduleState>((set) => ({
    dismissedScheduleKeys: [],
    dismissSchedule: (key) =>
      set((state) => ({
        dismissedScheduleKeys: state.dismissedScheduleKeys.includes(key)
          ? state.dismissedScheduleKeys
          : [...state.dismissedScheduleKeys, key],
      })),
  }));
