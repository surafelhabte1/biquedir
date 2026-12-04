import { apiRequest } from "@/src/services/api";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Text } from "@/src/components/ui/text";
import * as DocumentPicker from "expo-document-picker";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { getErrorMessage } from "@/src/utils/error-message";

type EvidenceUploadFieldProps = {
  tenantId: string;
  onUploadingChange?: (uploading: boolean) => void;
  value?: string;
  onChangeText?: (value: string) => void;
  error?: boolean;
  errorMessage?: string;
};

const evidenceTypes = ["application/pdf", "image/jpeg", "image/png"];
const maxEvidenceBytes = 5 * 1024 * 1024;

function getEvidenceType(name: string) {
  const extension = name.split(".").pop()?.toLowerCase();
  if (extension === "pdf") return "application/pdf";
  if (extension === "jpg" || extension === "jpeg") return "image/jpeg";
  if (extension === "png") return "image/png";
  return undefined;
}

export function EvidenceUploadField({
  tenantId,
  onUploadingChange,
  value,
  onChangeText,
  error,
  errorMessage,
}: EvidenceUploadFieldProps) {
  const { colors } = useTheme();
  const [filename, setFilename] = useState<string>();
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string>();

  useEffect(() => {
    if (!value) setFilename(undefined);
  }, [value]);

  async function pickDocument() {
    setUploadError(undefined);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: evidenceTypes,
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;

      const asset = result.assets[0];
      if (!asset) return;
      const mediaType = asset.mimeType ?? getEvidenceType(asset.name);
      if (!mediaType || !evidenceTypes.includes(mediaType)) {
        throw new Error("Attach a JPEG or PNG image, or a PDF.");
      }
      if (asset.size !== undefined && asset.size > maxEvidenceBytes) {
        throw new Error("The file must be 5 MB or smaller.");
      }

      setUploading(true);
      onUploadingChange?.(true);
      const body = new FormData();
      if (asset.file) {
        body.append("file", asset.file);
      } else {
        const nativeBody = body as FormData & {
          append(
            name: string,
            file: { uri: string; name: string; type: string },
          ): void;
        };
        nativeBody.append("file", {
          uri: asset.uri,
          name: asset.name,
          type: mediaType,
        });
      }
      const uploaded = await apiRequest<{ fileId: string; filename: string }>(
        `/api/platform/tenants/${encodeURIComponent(tenantId)}/files/payment-evidence`,
        { method: "POST", data: body },
      );
      setFilename(uploaded.filename);
      onChangeText?.(uploaded.fileId);
    } catch (error) {
      setUploadError(
        getErrorMessage(error, "We could not upload the file."),
      );
      onChangeText?.("");
    } finally {
      setUploading(false);
      onUploadingChange?.(false);
    }
  }

  function removeDocument() {
    setFilename(undefined);
    setUploadError(undefined);
    onChangeText?.("");
  }

  return (
    <View style={{ gap: 6 }}>
      <Text
        disableTranslation
        style={{
          color: colors.onSurface,
          fontSize: scale(12),
          fontFamily: "PlusJakartaSansMedium",
        }}
      >
        Evidence
      </Text>
      {value && filename ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            borderWidth: 1,
            borderColor: colors.outline,
            borderRadius: 10,
            padding: 12,
          }}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text disableTranslation numberOfLines={1}>
              {filename}
            </Text>
            <Text
              disableTranslation
              style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}
            >
              Document attached
            </Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Remove evidence"
            onPress={removeDocument}
            disabled={uploading}
          >
            <Text
              disableTranslation
              style={{ color: colors.primary, fontSize: scale(11) }}
            >
              Remove
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Choose an evidence document"
          onPress={() => void pickDocument()}
          disabled={uploading}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            borderWidth: 1,
            borderStyle: "dashed",
            borderColor: colors.outline,
            borderRadius: 10,
            padding: 14,
            backgroundColor: colors.surface,
          }}
        >
          <View style={{ flex: 1, gap: 3 }}>
            <Text disableTranslation>
              {uploading ? "Uploading document..." : "Choose a document"}
            </Text>
            <Text
              disableTranslation
              style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}
            >
              PDF, JPEG, or PNG · up to 5 MB
            </Text>
          </View>
        </TouchableOpacity>
      )}
      <Text
        disableTranslation
        style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}
      >
        Screenshot of the transfer.
      </Text>
      {uploadError || error ? (
        <Text
          disableTranslation
          style={{ color: colors.error, fontSize: scale(10) }}
        >
          {uploadError ?? errorMessage}
        </Text>
      ) : null}
    </View>
  );
}
