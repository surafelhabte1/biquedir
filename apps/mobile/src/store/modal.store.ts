import { create } from "zustand";
import type { ReactElement } from "react";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

// Confirmation modal
export type ConfirmationModalPropsType = {
  show?: boolean;
  title?: string;
  content?: string | ReactElement;
  okButtonText?: string;
  cancelButtonText?: string;
  onOk: () => void;
  onCancel: () => void;
};

export const defaultConfirmationModalProps: ConfirmationModalPropsType = {
  title: translateKey(en.common.confirmation),
  content: "Are you sure want to delete this item ?",
  okButtonText: translateKey(en.common.yesDelete),
  cancelButtonText: translateKey(en.common.noLeaveItThat),
  show: false,
  onOk: () => {},
  onCancel: () => {},
};

type ConfirmationModalStore = {
  confirmationModalProps: ConfirmationModalPropsType;
  setConfirmationModalProps: (
    props:
      | Partial<ConfirmationModalPropsType>
      | ((prev: ConfirmationModalPropsType) => ConfirmationModalPropsType),
  ) => void;
  openConfirmationModal: (props?: Partial<ConfirmationModalPropsType>) => void;
  closeConfirmationModal: () => void;
};

export const useConfirmationModalStore = create<ConfirmationModalStore>(
  (set) => ({
    confirmationModalProps: defaultConfirmationModalProps,

    setConfirmationModalProps: (props) =>
      set((state) => ({
        confirmationModalProps:
          typeof props === "function"
            ? props(state.confirmationModalProps)
            : {
                ...state.confirmationModalProps,
                ...props,
              },
      })),

    openConfirmationModal: (props = {}) =>
      set((state) => ({
        confirmationModalProps: {
          ...state.confirmationModalProps,
          ...props,
          show: true,
        },
      })),

    closeConfirmationModal: () =>
      set({
        confirmationModalProps: {
          ...defaultConfirmationModalProps,
          show: false,
        },
      }),
  }),
);

// Normal modal
export type ModalSearchConfig<T = any> = {
  enabled?: boolean;
  placeholder?: string;
  data?: T[];
  filterKey?: string | ((item: T) => string);
  filterFn?: (item: T, query: string) => boolean;
  renderItem?: (item: T, index: number) => ReactElement;
  keyExtractor?: (item: T, index: number) => string;
  emptyText?: string;
};

export type ModalPropsType<T = any> = {
  showLoadingSpin?: boolean;
  loadingText?: string;
  content?: string | ReactElement;
  show: boolean;
  widthPercent?: number;
  fullScreen?: boolean;
  /** When false, the Android back button won't close the modal. Defaults to true. */
  dismissable?: boolean;
  header?: {
    show?: boolean;
    title?: string | ReactElement;
    showCloseIcon?: boolean;
  };
  animationType?: "fade" | "slide" | "none";
  search?: ModalSearchConfig<T>;
};

export const defaultModalProps: ModalPropsType = {
  showLoadingSpin: true,
  loadingText: translateKey(en.common.loading),
  content: undefined,
  show: false,
  widthPercent: 90,
  fullScreen: false,
  header: {
    show: false,
    title: undefined,
    showCloseIcon: false,
  },
  animationType: "none",
};

type ModalStore = {
  modalProps: ModalPropsType;
  setModalProps: (
    props: Partial<ModalPropsType> | ((prev: ModalPropsType) => ModalPropsType),
  ) => void;
  openModal: (props?: Partial<ModalPropsType>) => void;
  closeModal: () => void;
};

export const useModalStore = create<ModalStore>((set) => ({
  modalProps: defaultModalProps,

  setModalProps: (props) =>
    set((state) => ({
      modalProps:
        typeof props === "function"
          ? props(state.modalProps)
          : {
              ...state.modalProps,
              ...props,
            },
    })),

  openModal: (props = {}) =>
    set((state) => ({
      modalProps: {
        ...state.modalProps,
        ...props,
        show: true,
      },
    })),

  closeModal: () =>
    set({
      modalProps: {
        ...defaultModalProps,
        show: false,
      },
    }),
}));
