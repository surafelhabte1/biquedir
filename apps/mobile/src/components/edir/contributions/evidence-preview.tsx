import i18n from "@/i18n";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { apiRequestWithResponse } from "@/src/services/api";
import {
  EvidencePreviewModal,
  type EvidencePreviewFile,
} from "@/src/components/common/evidence-preview-modal";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { blobToDataUri } from "@/src/utils/blob-to-data-uri";
import { ExternalLink, FileText, Image } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, StyleSheet } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

// Tappable evidence file chip that loads the file and previews images
// full-screen (PDFs are not previewable in the app yet).
export function EvidencePreview({
  tenantId,
  fileId,
  filename,
  label,
  variant = "chip",
}: {
  tenantId: string;
  fileId: string;
  filename?: string | null;
  label?: string;
  /** `box`: full-width dashed row with an open icon, used inside detail cards. */
  variant?: "chip" | "box";
}) {
  const { colors } = useTheme();
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<EvidencePreviewFile | null>(null);
  const displayLabel =
    label ?? (filename || translateKey(en.edir.contributions.viewEvidence));

  async function open() {
    setLoading(true);
    try {
      const response = await apiRequestWithResponse<Blob>(
        `/api/platform/tenants/${encodeURIComponent(tenantId)}/files/${encodeURIComponent(fileId)}`,
        { responseType: "blob" },
      );
      const file = response.data;
      const getHeader = (name: string) => {
        const headers = response.headers as unknown as {
          get?: (headerName: string) => unknown;
          [key: string]: unknown;
        };
        const value =
          typeof headers.get === "function"
            ? headers.get(name)
            : (headers[name.toLowerCase()] ?? headers[name]);
        return Array.isArray(value) ? value[0] : value;
      };
      const mediaType =
        String(getHeader("content-type") || file.type || "")
          .split(";")[0]
          ?.trim()
          .toLowerCase() ?? "";
      if (mediaType !== "application/pdf" && !mediaType.startsWith("image/")) {
        throw new Error(
          translateKey(
            en.edir.contributions.thisEvidenceFileTypeCannotBePreviewed,
          ),
        );
      }
      const contentDisposition = getHeader("content-disposition");
      const responseFilename =
        typeof contentDisposition === "string"
          ? contentDisposition.match(/filename="?([^";]+)"?/i)?.[1]
          : undefined;
      setPreview({
        mediaType,
        uri: await blobToDataUri(file, mediaType),
        filename: filename?.trim() || responseFilename || "evidence",
      });
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.contributions.couldNotPreviewEvidence),
        text2: getErrorMessage(
          error,
          translateKey(
            en.edir.governance.pleaseTryAgain,
            "edir.governance.pleaseTryAgain",
          ),
        ),
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={
          label ??
          i18n.t(translateKey(en.evidence.previewValue), {
            value0: filename ?? "evidence",
          })
        }
        onPress={() => void open()}
        disabled={loading}
        style={
          variant === "box"
            ? [
                styles.box,
                {
                  borderColor: colors.primary,
                  backgroundColor: colors.surfaceVariant,
                },
              ]
            : [styles.chip, { borderColor: colors.outline }]
        }
      >
        {loading ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : variant === "box" ? (
          <Image size={20} color={colors.primary} />
        ) : (
          <FileText size={16} color={colors.primary} />
        )}
        <Text
          disableTranslation
          numberOfLines={1}
          style={
            variant === "box"
              ? [styles.boxText, { color: colors.onSurface }]
              : [styles.chipText, { color: colors.primary }]
          }
        >
          {variant === "box" && !label
            ? translateKey(en.edir.contributions.viewEvidence)
            : displayLabel}
        </Text>
        {variant === "box" ? (
          <ExternalLink size={18} color={colors.onSurfaceVariant} />
        ) : null}
      </TouchableOpacity>
      <EvidencePreviewModal
        preview={preview}
        onClose={() => setPreview(null)}
      />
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
  box: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  boxText: {
    flex: 1,
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  chipText: {
    fontSize: scale(11),
    flexShrink: 1,
  },
});
