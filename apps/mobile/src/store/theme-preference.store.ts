import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type ThemeMode = "Light" | "Dark";

type ThemePreferenceState = {
  theme: ThemeMode;
  isHydrated: boolean;
  setTheme: (theme: ThemeMode) => void;
  setHydrated: (hydrated: boolean) => void;
};

export const useThemePreferenceStore = create<ThemePreferenceState>()(
  persist(
    (set) => ({
      theme: "Light",
      isHydrated: false,
      setTheme: (theme) => set({ theme }),
      setHydrated: (isHydrated) => set({ isHydrated }),
    }),
    {
      name: "theme-preference-storage",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ theme: state.theme }),
      onRehydrateStorage: () => (state, error) => {
        if (error) {
          console.warn("Failed to restore theme preference", error);
        }

        state?.setHydrated(true);
      },
    },
  ),
);
