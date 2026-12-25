import { View } from "react-native";
import { useTheme } from "react-native-paper";

import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

import {
  ConfirmationModalPropsType,
  defaultConfirmationModalProps,
  defaultModalProps,
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { scale } from "react-native-size-matters";

export const Index = () => {
  const { colors } = useTheme();
  const { setModalProps } = useModalStore();

  const { confirmationModalProps, setConfirmationModalProps } =
    useConfirmationModalStore();

  const closeModal = () => {
    setConfirmationModalProps((prev: ConfirmationModalPropsType) => ({
      ...defaultConfirmationModalProps,
      show: false,
    }));
    setModalProps((prev) => ({
      ...defaultModalProps,
      show: false,
    }));
  };

  const handleCancel = () => {
    confirmationModalProps?.onCancel?.();
    closeModal();
  };

  const handleConfirm = async () => {
    closeModal();
    await confirmationModalProps?.onOk?.();
  };

  return (
    <View className="w-full max-w-xl">
      <View className="flex-row justify-between items-center mb-3">
        <Text
          variant="titleMedium"
          className="flex-1"
          style={{
            fontFamily: "PlusJakartaSansBold",
            fontSize: scale(17),
            color: colors.onSurface,
          }}
          disableTranslation={true}
        >
          {confirmationModalProps.title ?? defaultConfirmationModalProps.title}
        </Text>
        {/* <TouchableOpacity onPress={handleCancel} className="pl-3">
          <AntDesign name="close" size={18} color="black" />
        </TouchableOpacity> */}
      </View>

      <View className="mb-4">
        {typeof confirmationModalProps.content === "string" ||
        typeof confirmationModalProps.content === "undefined" ? (
          <Text
            variant="bodyMedium"
            style={{ color: colors.onSurfaceVariant, lineHeight: 21 }}
            disableTranslation={true}
          >
            {confirmationModalProps.content ??
              defaultConfirmationModalProps.content?.toString()}
          </Text>
        ) : (
          confirmationModalProps.content
        )}
      </View>

      <View className="flex-row items-center justify-end gap-3">
        <Button
          title={
            confirmationModalProps.cancelButtonText ??
            defaultConfirmationModalProps.cancelButtonText ??
            translateKey(en.common.cancel)
          }
          onPress={handleCancel}
          mode={buttonMode.OUTLINE}
          tranparent={true}
          textColor={colors.onSurface}
          style={{
            marginBottom: 0,
            borderColor: colors.outline,
            borderWidth: 1,
            flex: 1,
          }}
          contentStyle={{ height: 44 }}
          labelStyle={{ fontSize: scale(12) }}
        />
        <Button
          title={
            confirmationModalProps.okButtonText ??
            defaultConfirmationModalProps.okButtonText ??
            translateKey(en.common.confirm)
          }
          onPress={handleConfirm}
          style={{ marginBottom: 0, flex: 1 }}
          contentStyle={{ height: 44 }}
          labelStyle={{ fontSize: scale(12) }}
        />
      </View>
    </View>
  );
};
