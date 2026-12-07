import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { apiRequest } from "@/src/services/api";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { Image } from "expo-image";
import { FileText } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, Modal, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";

const base64Chars =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function bytesToBase64(bytes: Uint8Array) {
  let output = "";
  for (let index = 0; index < bytes.length; index += 3) {
    const a = bytes[index]!;
    const b = bytes[index + 1];
    const c = bytes[index + 2];
    const chunk = (a << 16) | ((b ?? 0) << 8) | (c ?? 0);
    output += base64Chars[(chunk >> 18) & 63];
    output += base64Chars[(chunk >> 12) & 63];
    output += b === undefined ? "=" : base64Chars[(chunk >> 6) & 63];
    output += c === undefined ? "=" : base64Chars[chunk & 63];
  }
  return output;
}

type Preview = { mediaType: string; uri?: string } | null;

// Tappable evidence file chip that loads the file and previews images
// full-screen (PDFs are not previewable in the app yet).
export function EvidencePreview({
  tenantId,
  fileId,
  filename,
}: {
  tenantId: string;
  fileId: string;
  filename?: string | null;
}) {
  const { colors } = useTheme();
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<Preview>(null);

  async function open() {
    setLoading(true);
    try {
      const file = await apiRequest<Blob>(
        `/api/platform/tenants/${encodeURIComponent(tenantId)}/files/${encodeURIComponent(fileId)}`,
        { responseType: "blob" },
      );
      const mediaType = file.type.split(";")[0] ?? "";
      if (mediaType === "application/pdf") {
        setPreview({ mediaType });
      } else if (mediaType.startsWith("image/")) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        setPreview({
          mediaType,
          uri: `data:${mediaType};base64,${bytesToBase64(bytes)}`,
        });
      } else {
        throw new Error("This evidence file type cannot be previewed.");
      }
    } catch (error) {
      Toast.show({
        type: "error",
        text1: "Could not preview evidence",
        text2: getErrorMessage(error, "Please try again."),
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`Preview ${filename ?? "evidence"}`}
        onPress={() => void open()}
        disabled={loading}
        style={[styles.chip, { borderColor: colors.outline }]}
      >
        {loading ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : (
          <FileText size={16} color={colors.primary} />
        )}
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.chipText, { color: colors.primary }]}
        >
          {filename || "View evidence"}
        </Text>
      </TouchableOpacity>
      <Modal
        visible={Boolean(preview)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreview(null)}
      >
        <View style={[styles.backdrop, { backgroundColor: colors.scrim }]}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Close evidence preview"
            onPress={() => setPreview(null)}
            style={styles.close}
          >
            <Text disableTranslation style={{ color: colors.onPrimary }}>
              Close
            </Text>
          </TouchableOpacity>
          {preview?.uri ? (
            <Image
              source={{ uri: preview.uri }}
              contentFit="contain"
              style={styles.image}
            />
          ) : (
            <Text
              disableTranslation
              style={{ color: colors.onPrimary, textAlign: "center" }}
            >
              PDF preview is not available in the app yet.
            </Text>
          )}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    maxWidth: "100%",
  },
  chipText: {
    fontSize: scale(11),
    flexShrink: 1,
  },
  backdrop: {
    flex: 1,
    justifyContent: "center",
    padding: 20,
  },
  close: {
    position: "absolute",
    top: 48,
    right: 20,
    padding: 8,
    zIndex: 1,
  },
  image: {
    width: "100%",
    height: "80%",
  },
});
