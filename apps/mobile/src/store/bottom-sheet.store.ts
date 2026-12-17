import { create } from "zustand";
import type { ReactElement } from "react";
import { bottomSheetContainerStyleType } from "@/src/components/common/bottom-sheet";

export type BottomSheetPropsType = {
  show: boolean;
  title?: string | ReactElement;
  content?: string | ReactElement;
  contentKey?: string;
  children?: ReactElement;
  footer?: ReactElement;
  containerStyle?: bottomSheetContainerStyleType;
  fitToContents?: boolean;
  scrollableContent?: boolean;
  skipPartiallyExpanded?: boolean;
  keyboardBehavior?: "interactive" | "extend" | "fillParent";
  onClose?: () => void;
  showCloseIcon?: boolean;
  snapPoints?: string[] | "auto";
};

const defaultBottomSheetProps: BottomSheetPropsType = {
  show: false,
  title: undefined,
  content: undefined,
  contentKey: undefined,
  children: undefined,
  footer: undefined,
  containerStyle: undefined,
  fitToContents: false,
  scrollableContent: true,
  skipPartiallyExpanded: false,
  keyboardBehavior: undefined,
  onClose: undefined,
  showCloseIcon: true,
  snapPoints: undefined,
};

type BottomSheetStore = {
  bottomSheetProps: BottomSheetPropsType;

  setBottomSheetProps: (
    props:
      | Partial<BottomSheetPropsType>
      | ((prev: BottomSheetPropsType) => BottomSheetPropsType),
  ) => void;

  openBottomSheet: (props?: Partial<BottomSheetPropsType>) => void;
  closeBottomSheet: () => void;
};

export const useBottomSheetStore = create<BottomSheetStore>((set) => ({
  bottomSheetProps: defaultBottomSheetProps,

  setBottomSheetProps: (props) =>
    set((state) => ({
      bottomSheetProps:
        typeof props === "function"
          ? props(state.bottomSheetProps)
          : {
              ...state.bottomSheetProps,
              ...props,
            },
    })),

  openBottomSheet: (props) =>
    set((state) => ({
      bottomSheetProps: {
        ...state.bottomSheetProps,
        ...props,
        show: true,
      },
    })),

  closeBottomSheet: () =>
    set((state) => ({
      bottomSheetProps: {
        ...state.bottomSheetProps,
        ...defaultBottomSheetProps,
      },
    })),
}));
