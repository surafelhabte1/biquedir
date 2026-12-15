import { Camera, X } from "lucide-react-native";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { Index as Avatar, getSessionCookie } from "@/src/components/ui/avatar";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { apiRequest, apiEndpoint } from "@/src/services/api";
import { useUserStore } from "@/src/store/auth.store";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type Props = {
  name: string;
  tenantId?: string;
  avatarUri?: string | null;
  size?: number;
  editable?: boolean;
  uploadUrl?: string;
  onAvatarUpdated?: () => Promise<void> | void;
};

export function MemberAvatar({
  name,
  tenantId,
  avatarUri,
  size = 48,
  editable = false,
  uploadUrl,
  onAvatarUpdated,
}: Props) {
  const { colors } = useTheme();
  const token = useUserStore((state) => state.userData.token);
  const [uploading, setUploading] = useState(false);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [sessionCookie, setSessionCookie] = useState<string>();
  const [sessionCookieReady, setSessionCookieReady] = useState(false);

  useEffect(() => {
    if (!avatarUri?.startsWith("/api/") || !tenantId) {
      setSessionCookie(undefined);
      setSessionCookieReady(true);
      return;
    }

    let active = true;
    setSessionCookieReady(false);
    void getSessionCookie()
      .then((cookie) => {
        if (!active) return;
        setSessionCookie(cookie ?? undefined);
        setSessionCookieReady(true);
      })
      .catch((error) => {
        if (!active) return;
        console.error(
          "Failed to load the member-avatar session cookie.",
          error,
        );
        setSessionCookie(undefined);
        setSessionCookieReady(true);
      });

    return () => {
      active = false;
    };
  }, [avatarUri, tenantId, token]);

  const isAuthenticatedImage = avatarUri?.startsWith("/api/") ?? false;
  const authenticatedImageUri =
    avatarUri && isAuthenticatedImage && tenantId
      ? `${apiEndpoint}${avatarUri}${avatarUri.includes("?") ? "&" : "?"}tenantId=${encodeURIComponent(tenantId)}`
      : avatarUri;
  const image =
    avatarUri &&
    (!isAuthenticatedImage || (tenantId && sessionCookieReady))
      ? {
          uri: authenticatedImageUri ?? avatarUri,
          ...(isAuthenticatedImage
            ? {
                headers: {
                  ...(token ? { Authorization: `Bearer ${token}` } : {}),
                  ...(sessionCookie ? { Cookie: sessionCookie } : {}),
                },
              }
            : {}),
        }
      : undefined;

  async function pickAndUpload() {
    if (!editable || !uploadUrl || uploading) return;
    setUploading(true);
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Toast.show({
          type: "error",
          text1: translateKey(en.common.photoLibraryPermissionRequired),
        });
        return;
      }

      const selection = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1,
      });
      if (selection.canceled) return;
      const asset = selection.assets[0];
      if (!asset) return;

      const optimized = await ImageManipulator.manipulateAsync(
        asset.uri,
        [{ resize: { width: 512 } }],
        { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG },
      );
      const body = new FormData();
      const nativeBody = body as FormData & {
        append(
          name: string,
          file: { uri: string; name: string; type: string },
        ): void;
      };
      nativeBody.append("file", {
        uri: optimized.uri,
        name: "member-avatar.jpg",
        type: "image/jpeg",
      });

      await apiRequest<{ avatarUri: string }>(uploadUrl, {
        method: "POST",
        data: body,
        suppressGlobalErrorToast: true,
      });
      await onAvatarUpdated?.();
      Toast.show({
        type: "success",
        text1: translateKey(en.common.memberAvatarUpdated),
      });
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(en.common.memberAvatarUploadFailed),
        text2: getErrorMessage(error, translateKey(en.common.tryAgain)),
      });
    } finally {
      setUploading(false);
    }
  }

  return (
    <>
      <View
        style={[styles.wrapper, { width: scale(size), height: scale(size) }]}
      >
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={translateKey(en.common.viewMemberAvatar)}
          onPress={() => setPreviewVisible(true)}
          disabled={!image}
        >
          <Avatar
            title={name}
            image={image}
            type="IMAGE"
            size={size}
            containerStyle={{ marginRight: 0, borderRadius: scale(size / 2) }}
          />
        </TouchableOpacity>
        {editable && uploadUrl ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={translateKey(en.common.changeMemberAvatar)}
            onPress={() => void pickAndUpload()}
            disabled={uploading}
            style={[
              styles.editAction,
              {
                backgroundColor: colors.primary,
                borderColor: colors.surface,
                width: scale(22),
                height: scale(22),
                borderRadius: scale(11),
              },
            ]}
          >
            {uploading ? (
              <ActivityIndicator size="small" color={colors.onPrimary} />
            ) : (
              <Camera size={scale(13)} color={colors.onPrimary} />
            )}
          </TouchableOpacity>
        ) : null}
      </View>
      <Modal
        visible={previewVisible && Boolean(image)}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setPreviewVisible(false)}
      >
        <View style={styles.preview}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={translateKey(en.common.close)}
            onPress={() => setPreviewVisible(false)}
            style={StyleSheet.absoluteFill}
          />
          <Image
            source={image}
            resizeMode="contain"
            pointerEvents="none"
            style={styles.previewImage}
          />
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={translateKey(en.common.close)}
            onPress={() => setPreviewVisible(false)}
            style={styles.previewClose}
          >
            <X size={scale(24)} color="#fff" />
          </TouchableOpacity>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: "relative",
  },
  editAction: {
    position: "absolute",
    right: -3,
    bottom: -3,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  preview: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.96)",
    alignItems: "center",
    justifyContent: "center",
  },
  previewImage: {
    width: "100%",
    height: "100%",
  },
  previewClose: {
    position: "absolute",
    top: 48,
    right: 16,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
});
