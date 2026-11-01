import NetInfo from "@react-native-community/netinfo";
import { useEffect, useRef } from "react";
import {
  defaultModalProps,
  ModalPropsType,
  useModalStore,
} from "../store/modal.store";
import { OfflineMessage } from "../components/common/offline-message";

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
                message="No internet connection"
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
          content: <OfflineMessage message="Back online" hasInternet={true} />,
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
