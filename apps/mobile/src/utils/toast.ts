import { showMessage } from "react-native-flash-message";
import i18n from "@/i18n";
import { translateText } from "@/i18n/translationUtil";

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
      message: text1 ? translateText(text1, i18n.t) : "",
      description: text2 ? translateText(text2, i18n.t) : undefined,
      type: type === "error" ? "danger" : type,
    });
  },
};

export default Toast;
