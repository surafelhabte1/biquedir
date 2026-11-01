import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

export type UserDataType = {
  id: string | undefined;
  name: string | undefined;
  email: string | undefined;
  phone: string | undefined;
  emailVerified: boolean | undefined;
  image: string | undefined;
  createdAt: Date | undefined;
  updatedAt: Date | undefined;
  role: string | undefined;
  banned: boolean | undefined;
  banReason: string | undefined;
  banExpires: Date | undefined;
  token: string | undefined;
};

export const defaultUserData: UserDataType = {
  id: undefined,
  name: undefined,
  email: undefined,
  phone: undefined,
  emailVerified: undefined,
  image: undefined,
  createdAt: undefined,
  updatedAt: undefined,
  role: undefined,
  banned: undefined,
  banReason: undefined,
  banExpires: undefined,
  token: undefined,
};

const USER_DATA_STORAGE_KEY = "aute_storage_key";

type UserStore = {
  userData: UserDataType;
  isHydrated: boolean;

  setUserData: (
    data:
      | Partial<UserDataType>
      | UserDataType
      | ((prev: UserDataType) => UserDataType),
  ) => void;

  clearUserData: () => void;
  clearPersistedUserData: () => Promise<void>;
  setHydrated: (hydrated: boolean) => void;
};

export const useUserStore = create<UserStore>()(
  persist(
    (set) => ({
      userData: defaultUserData,
      isHydrated: false,

      setUserData: (data) =>
        set((state) => {
          if (typeof data === "function") {
            return {
              userData: data(state.userData),
            };
          }

          return {
            userData: {
              ...state.userData,
              ...data,
            },
          };
        }),

      clearUserData: () =>
        set({
          userData: defaultUserData,
        }),

      clearPersistedUserData: async () => {
        try {
          await AsyncStorage.removeItem(USER_DATA_STORAGE_KEY);

          set({
            userData: defaultUserData,
          });
        } catch (error) {
          console.warn("Failed to clear persisted user data", error);
        }
      },

      setHydrated: (hydrated) =>
        set({
          isHydrated: hydrated,
        }),
    }),
    {
      name: USER_DATA_STORAGE_KEY,

      storage: createJSONStorage(() => AsyncStorage),

      partialize: (state) => ({
        userData: state.userData,
      }),

      onRehydrateStorage: () => (state, error) => {
        if (error) {
          console.warn("Failed to restore user data", error);
        }

        state?.setHydrated(true);
      },
    },
  ),
);
