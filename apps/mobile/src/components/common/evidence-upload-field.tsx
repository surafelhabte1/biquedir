import { FileUp } from "lucide-react-native";
import { apiRequest } from "@/src/services/api";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Text } from "@/src/components/ui/text";
import * as DocumentPicker from "expo-document-picker";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { getErrorMessage } from "@/src/utils/error-message";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";

type EvidenceUploadFieldProps = {
  tenantId: string;
  label?: string;
  hint?: string;
  showExistingValue?: boolean;
  confirmRemoval?: boolean;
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
  label = translateKey(en.common.evidence),
  hint = translateKey(en.evidence.screenshotOfTheTransfer),
  showExistingValue = false,
  confirmRemoval = false,
  onUploadingChange,
  value,
  onChangeText,
  error,
  errorMessage,
}: EvidenceUploadFieldProps) {
  const { colors } = useTheme();
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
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
        throw new Error(translateKey(en.evidence.attachAJpegOrPngImageOrAPdf));
      }
      if (asset.size !== undefined && asset.size > maxEvidenceBytes) {
        throw new Error(translateKey(en.evidence.theFileMustBe5MBOrSmaller));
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
        getErrorMessage(
          error,
          translateKey(en.evidence.weCouldNotUploadTheFile),
        ),
      );
    } finally {
      setUploading(false);
      onUploadingChange?.(false);
    }
  }

  function clearDocument() {
    setFilename(undefined);
    setUploadError(undefined);
    onChangeText?.("");
  }

  function removeDocument() {
    if (!confirmRemoval) {
      clearDocument();
      return;
    }

    openConfirmationModal({
      title: translateKey(en.evidence.confirmRemoveDocument),
      content: translateKey(en.evidence.confirmRemoveDocumentDescription),
      okButtonText: translateKey(en.common.remove),
      cancelButtonText: translateKey(en.common.cancel),
      onOk: clearDocument,
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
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
        {label}
      </Text>
      {value && (filename || showExistingValue) ? (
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
              {filename ??
                (showExistingValue
                  ? value
                  : translateKey(en.evidence.documentAttached))}
            </Text>
            <Text
              disableTranslation
              style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}
            >
              {translateKey(en.evidence.documentAttached)}
            </Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={translateKey(en.evidence.removeEvidence)}
            onPress={removeDocument}
            disabled={uploading}
          >
            <Text
              disableTranslation
              style={{ color: colors.primary, fontSize: scale(11) }}
            >
              {translateKey(en.common.remove)}
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={translateKey(
            en.evidence.chooseAnEvidenceDocument,
          )}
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
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: colors.primaryContainer,
            }}
          >
            <FileUp size={20} color={colors.primary} />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text disableTranslation>
              {uploading
                ? translateKey(en.evidence.uploadingDocument)
                : translateKey(en.evidence.chooseADocument)}
            </Text>
            <Text
              disableTranslation
              style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}
            >
              {translateKey(en.evidence.acceptedTypesAndMaxSize)}
            </Text>
          </View>
        </TouchableOpacity>
      )}
      <Text
        disableTranslation
        style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}
      >
        {hint}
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
