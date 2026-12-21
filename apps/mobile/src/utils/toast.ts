import { hideMessage, showMessage } from "react-native-flash-message";
import i18n from "@/i18n";
import { translateText } from "@/i18n/translationUtil";

type ToastType = "success" | "error" | "info";
const DISMISS_AFTER_MS = 2000;

let dismissTimer: ReturnType<typeof setTimeout> | null = null;
let dismissAt = 0;
let remainingMs = 0;
let dismissalPaused = false;

function clearDismissTimer() {
  if (dismissTimer) clearTimeout(dismissTimer);
  dismissTimer = null;
}

function scheduleDismissal(duration: number) {
  clearDismissTimer();
  remainingMs = duration;
  dismissalPaused = false;
  dismissAt = Date.now() + duration;
  dismissTimer = setTimeout(() => {
    dismissTimer = null;
    remainingMs = 0;
    dismissalPaused = false;
    hideMessage();
  }, duration);
}

export function pauseFlashMessageDismissal() {
  if (!dismissTimer || dismissalPaused) return;
  clearDismissTimer();
  remainingMs = Math.max(0, dismissAt - Date.now());
  dismissalPaused = true;
}

export function resumeFlashMessageDismissal() {
  if (!dismissalPaused) return;
  if (remainingMs <= 0) {
    dismissFlashMessage();
    return;
  }
  scheduleDismissal(remainingMs);
}

export function dismissFlashMessage() {
  clearDismissTimer();
  remainingMs = 0;
  dismissalPaused = false;
  hideMessage();
}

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
      position: "top",
      autoHide: false,
      hideOnPress: false,
    });
    scheduleDismissal(DISMISS_AFTER_MS);
  },
};

export default Toast;
