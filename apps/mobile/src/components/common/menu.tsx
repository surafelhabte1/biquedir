import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import {
  ModalPropsType,
  ModalSearchConfig,
  useModalStore,
} from "@/src/store/modal.store";

import { ReactElement, useMemo } from "react";
import { ViewStyle } from "react-native";
import { Menu } from "react-native-paper";
import { useTranslation } from "react-i18next";
import { translateText } from "@/i18n/translationUtil";

export type MenuItemtype = {
  title: string;
  value: any;
  leadingIcon?: string | ReactElement;
  titleColor?: string;
  disabled?: boolean;
  onPress: (item: any) => void;
};

export type MenuSearchConfig = Omit<ModalSearchConfig, "data" | "renderItem">;

export const Index = ({
  items,
  headerTitle,
  onClose,
  icon,
  disabled,
  search,
  showCloseIcon = false,
  closeBeforePress = false,
  accessibilityLabel,
  style,
  trigger = "press",
}: {
  items: MenuItemtype[];
  headerTitle: string;
  onClose?: () => void;
  icon: ReactElement;
  disabled?: boolean;
  search?: MenuSearchConfig;
  showCloseIcon?: boolean;
  closeBeforePress?: boolean;
  accessibilityLabel?: string;
  style?: ViewStyle;
  trigger?: "press" | "longPress";
}) => {
  const { setModalProps } = useModalStore();
  const { t } = useTranslation();

  const searchEnabled = search ? (search.enabled ?? true) : false;

  const modalValues = useMemo(
    () => ({
      show: false,
      showLoadingSpin: false,
      header: {
        show: true,
        title: headerTitle,
        showCloseIcon,
      },
      search: searchEnabled
        ? {
            enabled: true,
            placeholder: search?.placeholder,
            filterKey: search?.filterKey,
            filterFn: search?.filterFn,
            keyExtractor: search?.keyExtractor,
            emptyText: search?.emptyText,
            data: items,
            renderItem: (item: MenuItemtype) => (
              <Menu.Item
                key={item.title}
                title={translateText(item.title, t)}
                leadingIcon={
                  typeof item.leadingIcon === "string"
                    ? item.leadingIcon
                    : item.leadingIcon
                      ? () => item.leadingIcon
                      : undefined
                }
                titleStyle={
                  item.titleColor ? { color: item.titleColor } : undefined
                }
                disabled={item.disabled}
                onPress={async () => {
                  if (closeBeforePress) {
                    setModalProps((prev: ModalPropsType) => ({
                      ...prev,
                      show: false,
                    }));
                  }
                  await item?.onPress?.(item);
                  if (!closeBeforePress) {
                    setModalProps((prev: ModalPropsType) => ({
                      ...prev,
                      show: false,
                    }));
                  }
                  onClose?.();
                }}
              />
            ),
          }
        : undefined,
      content: (
        <>
          {items.map((item: MenuItemtype) => (
            <Menu.Item
              key={item.title}
              title={translateText(item.title, t)}
              leadingIcon={
                typeof item?.leadingIcon === "string"
                  ? item.leadingIcon
                  : item?.leadingIcon
                    ? () => item.leadingIcon
                    : undefined
              }
              titleStyle={
                item.titleColor ? { color: item.titleColor } : undefined
              }
              disabled={item.disabled}
              onPress={async () => {
                if (closeBeforePress) {
                  setModalProps((prev: ModalPropsType) => ({
                    ...prev,
                    show: false,
                  }));
                }
                await item?.onPress?.(item);
                if (!closeBeforePress) {
                  setModalProps((prev: ModalPropsType) => ({
                    ...prev,
                    show: false,
                  }));
                }
                onClose?.();
              }}
            />
          ))}
        </>
      ),
    }),
    [
      headerTitle,
      items,
      onClose,
      search?.emptyText,
      search?.filterFn,
      search?.filterKey,
      search?.keyExtractor,
      search?.placeholder,
      searchEnabled,
      showCloseIcon,
      closeBeforePress,
      setModalProps,
    ],
  );

  const openMenu = () => {
    setModalProps((prev: ModalPropsType) => ({
      ...modalValues,
      show: true,
    }));
  };

  return (
    <TouchableOpacity
      onPress={trigger === "press" ? openMenu : undefined}
      onLongPress={trigger === "longPress" ? openMenu : undefined}
      disabled={disabled}
      style={[
        {
          justifyContent: "center",
        },
        style,
      ]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      {icon}
    </TouchableOpacity>
  );
};
