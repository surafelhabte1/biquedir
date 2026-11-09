import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { ProductCode } from "../../../../packages/contracts/src/platform/product";

const TENANT_STORAGE_KEY = "tenant_storage_key";

export type Tenant = {
  id: string;
  name: string;
  product?: ProductCode;
};
type TenantState = {
  tenant: Partial<Tenant> | undefined;
  skipOnBoarding: boolean;
  isHydrated: boolean;

  setTenant: (tenant: Partial<Tenant> | undefined) => void;
  setSkipOnBoarding: (skip: boolean) => void;

  clearSelection: () => void;
  setHydrated: (hydrated: boolean) => void;
};

export const useTenantStore = create<TenantState>()(
  persist(
    (set) => ({
      tenant: undefined,
      skipOnBoarding: false,
      isHydrated: false,

      setTenant: (tenant) =>
        set({
          tenant: tenant,
        }),

      setSkipOnBoarding: (skip) =>
        set({
          skipOnBoarding: skip,
        }),

      clearSelection: () =>
        set({
          tenant: undefined,
        }),

      setHydrated: (hydrated) =>
        set({
          isHydrated: hydrated,
        }),
    }),
    {
      name: TENANT_STORAGE_KEY,
      storage: createJSONStorage(() => AsyncStorage),

      partialize: (state) => ({
        tenant: state.tenant,
        skipOnBoarding: state.skipOnBoarding,
      }),

      onRehydrateStorage: () => (state, error) => {
        if (error) {
          console.warn("Failed to restore tenant selection", error);
        }

        state?.setHydrated(true);
      },
    },
  ),
);
