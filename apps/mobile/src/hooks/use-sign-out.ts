import { useState } from "react";
import { router } from "expo-router";
import { signOut } from "@/lib/auth/auth-client";
import { useTenantStore } from "@/src/store/tenant.store";
import { useUserStore } from "@/src/store/auth.store";
import { unregisterDevicePushToken } from "@/src/services/push-notifications";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { useModalStore } from "@/src/store/modal.store";

export function useSignOut() {
  const openModal = useModalStore((state) => state.openModal);
  const closeModal = useModalStore((state) => state.closeModal);
  const clearPersistedUserData = useUserStore(
    (state) => state.clearPersistedUserData,
  );
  const clearSelection = useTenantStore((state) => state.clearSelection);
  const setSkipOnBoarding = useTenantStore((state) => state.setSkipOnBoarding);
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    openModal({
      showLoadingSpin: true,
      loadingText: translateKey(en.app.signingOut),
      content: undefined,
      search: undefined,
      dismissable: false,
      widthPercent: 50,
      header: { show: false, showCloseIcon: false },
    });
    try {
      try {
        await unregisterDevicePushToken();
      } catch (error) {
        console.warn("Could not unregister the BIQUEDIR push token.", error);
      }
      await signOut();
      await clearPersistedUserData();
      clearSelection();
      // Show onboarding again; finishing or skipping it leads to login.
      setSkipOnBoarding(false);
      router.replace("/(onBoarding)");
    } catch (signOutError) {
      Toast.show({
        type: "error",
        text1: translateKey(en.app.couldntSignOut),
        text2: getErrorMessage(
          signOutError,
          translateKey(
            en.language.error.description,
            "language.error.description",
          ),
        ),
      });
    } finally {
      closeModal();
      setSigningOut(false);
    }
  };

  return { handleSignOut, signingOut };
}
