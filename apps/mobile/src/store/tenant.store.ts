import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { ProductCode } from "../../../../packages/contracts/src/platform/product";

const TENANT_STORAGE_KEY = "tenant_storage_key";

export type Tenant = {
  id: string;
  name: string;
  product?: ProductCode;
  workspaceId?: string;
  audience?: "ADMIN" | "MEMBER";
  role?: string;
};
export type HistoricalEqubCycleContext = {
  tenantId: string;
  workspaceId: string;
  cycleId: string;
  cycleName: string;
};
type TenantState = {
  tenant: Partial<Tenant> | undefined;
  historicalCycle: HistoricalEqubCycleContext | undefined;
  skipOnBoarding: boolean;
  isHydrated: boolean;

  setTenant: (tenant: Partial<Tenant> | undefined) => void;
  updateTenantName: (name: string) => void;
  setHistoricalCycle: (cycle: HistoricalEqubCycleContext | undefined) => void;
  clearHistoricalCycle: () => void;
  setSkipOnBoarding: (skip: boolean) => void;

  clearSelection: () => void;
  setHydrated: (hydrated: boolean) => void;
};

export const useTenantStore = create<TenantState>()(
  persist(
    (set) => ({
      tenant: undefined,
      historicalCycle: undefined,
      skipOnBoarding: false,
      isHydrated: false,

      setTenant: (tenant) =>
        set({
          tenant: tenant,
          historicalCycle: undefined,
        }),

      updateTenantName: (name) =>
        set((state) => ({
          tenant: state.tenant ? { ...state.tenant, name } : state.tenant,
        })),

      setHistoricalCycle: (cycle) =>
        set({
          historicalCycle: cycle,
        }),

      clearHistoricalCycle: () =>
        set({
          historicalCycle: undefined,
        }),

      setSkipOnBoarding: (skip) =>
        set({
          skipOnBoarding: skip,
        }),

      clearSelection: () =>
        set({
          tenant: undefined,
          historicalCycle: undefined,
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
