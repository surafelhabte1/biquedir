import NetInfo from "@react-native-community/netinfo";
import { useEffect, useRef } from "react";
import {
  defaultModalProps,
  ModalPropsType,
  useModalStore,
} from "../store/modal.store";
import { OfflineMessage } from "../components/common/offline-message";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export const useNetworkStatus = () => {
  const { setModalProps } = useModalStore();

  const wasConnected = useRef(true);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const connected = state.isConnected ?? false;

      if (wasConnected.current && !connected) {
        try {
          setModalProps({
            ...defaultModalProps,
            show: true,
            dismissable: false,
            content: (
              <OfflineMessage
                message={translateKey(en.common.noInternetConnection)}
                hasInternet={false}
              />
            ),
            header: {
              show: false,
            },
          });
        } catch (e: any) {
          setModalProps((prev: ModalPropsType) => ({
            ...defaultModalProps,
            show: false,
          }));
        }
      }

      if (!wasConnected.current && connected) {
        setModalProps({
          ...defaultModalProps,
          show: true,
          content: <OfflineMessage message={translateKey(en.common.backOnline)} hasInternet={true} />,
          header: {
            show: false,
          },
        });

        setTimeout(() => {
          setModalProps((prev: ModalPropsType) => ({
            ...defaultModalProps,
            show: false,
          }));
        }, 2000);
      }

      wasConnected.current = connected;
    });

    return unsubscribe;
  }, []);
};
