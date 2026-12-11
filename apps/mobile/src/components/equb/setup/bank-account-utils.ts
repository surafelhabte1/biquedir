import * as Clipboard from "expo-clipboard";
import Toast from "@/src/utils/toast";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

export async function copyEqubBankAccountNumber(accountNumber: string) {
  try {
    await Clipboard.setStringAsync(accountNumber);
    Toast.show({
      type: "success",
      text1: translateKey(en.common.copiedToClipboard),
    });
  } catch {
    Toast.show({
      type: "error",
      text1: translateKey(en.common.couldNotCopyToClipboard),
    });
  }
}
