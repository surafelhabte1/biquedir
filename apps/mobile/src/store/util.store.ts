import { create } from "zustand";

type UtilValue = {
  activeItemsTab: any;
  appName?: string;
  appVersion?: string;
  theme?: "Dark" | "Light";
  [key: string]: any;
};

type UtilState = {
  data: UtilValue;

  set: <T>(name: string, value: T) => void;
  get: <T>(name: string) => T | undefined;
  remove: (name: string) => void;
  clear: () => void;
};

export const useUtilStore = create<UtilState>((set, get) => ({
  data: {
    activeItemsTab: 0,
    appName: "Biquedir",
    appVersion: "BIQ v2.1",
    theme: "Light",
  },

  set: (name, value) =>
    set((state) => ({
      data: {
        ...state.data,
        [name]: value as UtilValue,
      },
    })),

  get: <T>(name: string) => get().data[name] as T | undefined,

  remove: (name) =>
    set((state) => {
      const data = { ...state.data };
      delete data[name];

      return { data };
    }),

  clear: () =>
    set({
      data: {
        activeItemsTab: undefined,
        appName: undefined,
        appVersion: undefined,
        theme: "Light",
      },
    }),
}));
