import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type OverviewView = "grid" | "list";

type OverviewViewState = {
  view: OverviewView;
  setView: (view: OverviewView) => void;
};

export const useOverviewViewStore = create<OverviewViewState>()(
  persist(
    (set) => ({
      view: "grid",
      setView: (view) => set({ view }),
    }),
    {
      name: "overview-view-preference-storage",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ view: state.view }),
      onRehydrateStorage: () => (_state, error) => {
        if (error) {
          console.warn("Failed to restore overview view preference", error);
        }
      },
    },
  ),
);
