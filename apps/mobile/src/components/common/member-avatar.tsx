import { Camera, X } from "lucide-react-native";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { File, Paths } from "expo-file-system";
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
  onAvatarUpdated?: (avatarUri: string) => Promise<void> | void;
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
  const [localPreviewUri, setLocalPreviewUri] = useState<string>();
  const [cachedAvatar, setCachedAvatar] = useState<{
    sourceUri: string;
    localUri: string;
  }>();
  const uploadedAvatarUriRef = useRef<string | null>(null);
  const visibleAvatarUri = localPreviewUri ?? avatarUri;

  useEffect(() => {
    if (
      uploadedAvatarUriRef.current &&
      avatarUri === uploadedAvatarUriRef.current
    ) {
      return;
    }

    uploadedAvatarUriRef.current = null;
    setLocalPreviewUri(undefined);
  }, [avatarUri]);

  useEffect(() => {
    if (!visibleAvatarUri?.startsWith("/api/") || !tenantId) {
      setCachedAvatar(undefined);
      return;
    }

    let active = true;
    const sourceUri = visibleAvatarUri;
    const url = `${apiEndpoint}${sourceUri}${sourceUri.includes("?") ? "&" : "?"}tenantId=${encodeURIComponent(tenantId)}`;
    const fileId = sourceUri.split("/").pop()?.split("?")[0] || "avatar";
    const destination = new File(Paths.cache, `member-avatar-${fileId}.image`);

    async function cacheAuthenticatedAvatar() {
      try {
        if (destination.exists) {
          if (active) {
            setCachedAvatar({ sourceUri, localUri: destination.uri });
          }
          return;
        }

        const cookie = await getSessionCookie();
        if (!active) return;

        const downloaded = await File.downloadFileAsync(url, destination, {
          idempotent: true,
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(cookie ? { Cookie: cookie } : {}),
          },
        });
        if (active) {
          setCachedAvatar({ sourceUri, localUri: downloaded.uri });
        }
      } catch (error) {
        if (active) {
          console.error("Failed to load a member avatar image.", error);
        }
      }
    }

    void cacheAuthenticatedAvatar();

    return () => {
      active = false;
    };
  }, [visibleAvatarUri, tenantId, token]);

  const isAuthenticatedImage = visibleAvatarUri?.startsWith("/api/") ?? false;
  const authenticatedImageUri =
    visibleAvatarUri && isAuthenticatedImage && tenantId
      ? `${apiEndpoint}${visibleAvatarUri}${visibleAvatarUri.includes("?") ? "&" : "?"}tenantId=${encodeURIComponent(tenantId)}`
      : visibleAvatarUri;
  const imageUri =
    localPreviewUri ??
    (cachedAvatar?.sourceUri === visibleAvatarUri
      ? cachedAvatar?.localUri
      : isAuthenticatedImage
        ? undefined
        : authenticatedImageUri);
  const image =
    imageUri ? { uri: imageUri } : undefined;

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

      setLocalPreviewUri(asset.uri);
      const optimized = await ImageManipulator.manipulateAsync(
        asset.uri,
        [{ resize: { width: 512 } }],
        { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG },
      );
      setLocalPreviewUri(optimized.uri);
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

      const uploaded = await apiRequest<{ avatarUri: string }>(uploadUrl, {
        method: "POST",
        data: body,
        suppressGlobalErrorToast: true,
      });
      uploadedAvatarUriRef.current = uploaded.avatarUri;
      await onAvatarUpdated?.(uploaded.avatarUri);
      Toast.show({
        type: "success",
        text1: translateKey(en.common.memberAvatarUpdated),
      });
    } catch (error) {
      uploadedAvatarUriRef.current = null;
      setLocalPreviewUri(undefined);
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
