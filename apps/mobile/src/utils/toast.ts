import { showMessage } from "react-native-flash-message";

type ToastType = "success" | "error" | "info";

// Drop-in replacement for react-native-toast-message's default export -
// every call site already uses Toast.show({type, text1, text2}), so this
// keeps that exact shape and just renders through <FlashMessage /> (already
// mounted in app/_layout.tsx) instead of a second, separate toast host.
const Toast = {
  show: ({
    type,
    text1,
    text2,
  }: {
    type: ToastType;
    text1?: string;
    text2?: string;
  }) => {
    showMessage({
      message: text1 ?? "",
      description: text2,
      type: type === "error" ? "danger" : type,
    });
  },
};

export default Toast;
