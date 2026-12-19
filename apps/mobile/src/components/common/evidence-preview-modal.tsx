import { Download, Share2 } from "lucide-react-native";
import * as FileSystem from "expo-file-system/legacy";
import {
  ActivityIndicator,
  Platform,
  Share,
  StyleSheet,
  View,
} from "react-native";
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
} from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { useEffect, useRef, useState } from "react";
import { useTheme } from "react-native-paper";
import { Image } from "expo-image";
import { scale } from "react-native-size-matters";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { useModalStore } from "@/src/store/modal.store";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

export type EvidencePreviewFile = {
  mediaType: string;
  uri: string;
  filename: string;
};

function getDownloadFilename(filename: string, mediaType: string) {
  const extension =
    mediaType === "application/pdf"
      ? "pdf"
      : mediaType === "image/png"
        ? "png"
        : mediaType === "image/webp"
          ? "webp"
          : "jpg";
  const safeName =
    filename
      .trim()
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .replace(/^\.+/, "")
      .replace(/\.[a-zA-Z0-9]{1,8}$/, "") || "evidence";
  return `${safeName}.${extension}`;
}

function ZoomableImage({ uri }: { uri: string }) {
  const scaleValue = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const panStartX = useSharedValue(0);
  const panStartY = useSharedValue(0);
  const viewportWidth = useSharedValue(0);
  const viewportHeight = useSharedValue(0);

  const pinchGesture = usePinchGesture({
    onUpdate: (event) => {
      "worklet";
      scaleValue.value = Math.min(
        5,
        Math.max(1, savedScale.value * event.scale),
      );
    },
    onDeactivate: () => {
      "worklet";
      savedScale.value = scaleValue.value;
      if (scaleValue.value <= 1) {
        translateX.value = 0;
        translateY.value = 0;
        panStartX.value = 0;
        panStartY.value = 0;
      }
    },
  });
  const panGesture = usePanGesture({
    maxPointers: 1,
    onActivate: () => {
      "worklet";
      panStartX.value = translateX.value;
      panStartY.value = translateY.value;
    },
    onUpdate: (event) => {
      "worklet";
      if (scaleValue.value <= 1) return;
      const maxX = (viewportWidth.value * (scaleValue.value - 1)) / 2;
      const maxY = (viewportHeight.value * (scaleValue.value - 1)) / 2;
      translateX.value = Math.max(
        -maxX,
        Math.min(maxX, panStartX.value + event.translationX),
      );
      translateY.value = Math.max(
        -maxY,
        Math.min(maxY, panStartY.value + event.translationY),
      );
    },
  });
  const gesture = useSimultaneousGestures(pinchGesture, panGesture);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scaleValue.value },
    ],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <View
        style={styles.imageViewport}
        onLayout={(event) => {
          viewportWidth.value = event.nativeEvent.layout.width;
          viewportHeight.value = event.nativeEvent.layout.height;
        }}
      >
        <Animated.View style={[styles.zoomedImage, animatedStyle]}>
          <Image
            source={{ uri }}
            contentFit="contain"
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

function EvidencePreviewContent({
  preview,
  onClose,
}: {
  preview: EvidencePreviewFile;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const [downloading, setDownloading] = useState(false);
  const [sharing, setSharing] = useState(false);

  async function shareEvidence() {
    setSharing(true);
    try {
      const separatorIndex = preview.uri.indexOf(",");
      const base64 = preview.uri.slice(separatorIndex + 1);
      if (separatorIndex === -1 || !base64) {
        throw new Error(
          translateKey(
            en.edir.contributions.evidenceFileDataIsUnavailable,
          ),
        );
      }
      if (!FileSystem.cacheDirectory) {
        throw new Error(
          translateKey(en.edir.contributions.deviceStorageIsUnavailable),
        );
      }
      const filename = getDownloadFilename(
        preview.filename,
        preview.mediaType,
      );
      const localUri = `${FileSystem.cacheDirectory}${Date.now()}-${filename}`;
      await FileSystem.writeAsStringAsync(localUri, base64, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const Sharing = await import("expo-sharing");
      if (!(await Sharing.isAvailableAsync())) {
        throw new Error(
          translateKey(en.edir.contributions.systemSharingIsUnavailable),
        );
      }
      await Sharing.shareAsync(localUri, {
        mimeType: preview.mediaType,
        UTI:
          preview.mediaType === "application/pdf"
            ? "com.adobe.pdf"
            : undefined,
        dialogTitle: preview.filename,
      });
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.contributions.couldNotShareEvidence),
        text2: getErrorMessage(
          error,
          translateKey(en.edir.governance.pleaseTryAgain),
        ),
      });
    } finally {
      setSharing(false);
    }
  }

  async function downloadEvidence() {
    if (!preview) return;
    setDownloading(true);
    try {
      const separatorIndex = preview.uri.indexOf(",");
      const base64 = preview.uri.slice(separatorIndex + 1);
      if (separatorIndex === -1 || !base64) {
        throw new Error(
          translateKey(
            en.edir.contributions.evidenceFileDataIsUnavailable,
          ),
        );
      }

      const filename = getDownloadFilename(preview.filename, preview.mediaType);
      if (Platform.OS === "web") {
        const link = document.createElement("a");
        link.href = preview.uri;
        link.download = filename;
        link.click();
        return;
      }

      if (Platform.OS === "android") {
        const directory =
          await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
        if (!directory.granted) return;
        const filenameWithoutExtension = filename.replace(/\.[^.]+$/, "");
        const destination =
          await FileSystem.StorageAccessFramework.createFileAsync(
            directory.directoryUri,
            filenameWithoutExtension,
            preview.mediaType,
          );
        await FileSystem.writeAsStringAsync(destination, base64, {
          encoding: FileSystem.EncodingType.Base64,
        });
        Toast.show({
          type: "success",
          text1: translateKey(en.edir.contributions.evidenceSaved),
        });
        return;
      }

      if (!FileSystem.cacheDirectory) {
        throw new Error(
          translateKey(en.edir.contributions.deviceStorageIsUnavailable),
        );
      }
      const localUri = `${FileSystem.cacheDirectory}${Date.now()}-${filename}`;
      await FileSystem.writeAsStringAsync(localUri, base64, {
        encoding: FileSystem.EncodingType.Base64,
      });
      await Share.share({ title: filename, url: localUri });
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.contributions.couldNotDownloadEvidence),
        text2: getErrorMessage(
          error,
          translateKey(
            en.edir.governance.pleaseTryAgain,
            "edir.governance.pleaseTryAgain",
          ),
        ),
      });
    } finally {
      setDownloading(false);
    }
  }

  const isImage = preview.mediaType.startsWith("image/");

  return (
    <GestureHandlerRootView style={{ flex: 1, width: "100%" }}>
      <View style={styles.backdrop}>
        <View style={styles.toolbar}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={translateKey(
              en.edir.contributions.closeEvidencePreview,
            )}
            onPress={onClose}
            style={styles.toolbarButton}
          >
            <Text disableTranslation style={{ color: colors.onSurface }}>
              {translateKey(en.common.close, "common.close")}
            </Text>
          </TouchableOpacity>
          {preview.mediaType === "application/pdf" &&
          Platform.OS !== "web" ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={translateKey(
                en.edir.contributions.openOrShareEvidence,
              )}
              onPress={() => void shareEvidence()}
              disabled={sharing}
              style={styles.toolbarButton}
            >
              {sharing ? (
                <ActivityIndicator size="small" color={colors.onSurface} />
              ) : (
                <Share2 size={18} color={colors.onSurface} />
              )}
              <Text disableTranslation style={{ color: colors.onSurface }}>
                {translateKey(en.edir.contributions.openOrShareEvidence)}
              </Text>
            </TouchableOpacity>
          ) : null}
          <Text
            disableTranslation
            numberOfLines={1}
            style={[styles.filename, { color: colors.onSurface }]}
          >
            {preview.filename}
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={translateKey(
              en.edir.contributions.downloadEvidence,
            )}
            onPress={() => void downloadEvidence()}
            disabled={downloading}
            style={styles.toolbarButton}
          >
            {downloading ? (
              <ActivityIndicator size="small" color={colors.onSurface} />
            ) : (
              <Download size={18} color={colors.onSurface} />
            )}
            <Text disableTranslation style={{ color: colors.onSurface }}>
              {translateKey(en.edir.contributions.downloadEvidence)}
            </Text>
          </TouchableOpacity>
        </View>
        {isImage ? (
          <ZoomableImage uri={preview.uri} />
        ) : preview.mediaType === "application/pdf" ? (
          <Text
            disableTranslation
            style={[styles.pdfMessage, { color: colors.onSurface }]}
          >
            {translateKey(
              en.edir.contributions.pdfPreviewIsNotAvailableInTheAppYet,
            )}
          </Text>
        ) : null}
        {isImage ? (
          <Text
            disableTranslation
            style={[styles.zoomHint, { color: colors.onSurface }]}
          >
            {translateKey(en.edir.contributions.pinchToZoom)}
          </Text>
        ) : null}
      </View>
    </GestureHandlerRootView>
  );
}

export function EvidencePreviewModal({
  preview,
  onClose,
}: {
  preview: EvidencePreviewFile | null;
  onClose: () => void;
}) {
  const openModal = useModalStore((state) => state.openModal);
  const closeModal = useModalStore((state) => state.closeModal);
  const isModalOpen = useModalStore((state) => state.modalProps.show);
  const onCloseRef = useRef(onClose);
  const wasOpenRef = useRef(false);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!preview) return;
    const dismiss = () => {
      closeModal();
    };
    openModal({
      content: <EvidencePreviewContent preview={preview} onClose={dismiss} />,
      showLoadingSpin: false,
      widthPercent: 90,
      fullScreen: true,
      animationType: "fade",
    });
    return () => closeModal();
  }, [closeModal, openModal, preview]);

  useEffect(() => {
    if (preview && wasOpenRef.current && !isModalOpen) {
      wasOpenRef.current = false;
      onCloseRef.current();
      return;
    }
    wasOpenRef.current = isModalOpen;
  }, [isModalOpen, preview]);

  return null;
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingTop: 52,
    paddingBottom: 28,
  },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 16,
  },
  toolbarButton: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 8,
  },
  filename: {
    flex: 1,
    textAlign: "center",
    fontSize: scale(12),
  },
  imageViewport: {
    flex: 1,
    width: "100%",
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  zoomedImage: {
    width: "100%",
    height: "100%",
  },
  pdfMessage: {
    flex: 1,
    textAlign: "center",
    textAlignVertical: "center",
  },
  zoomHint: {
    textAlign: "center",
    paddingTop: 12,
    fontSize: scale(11),
  },
});
