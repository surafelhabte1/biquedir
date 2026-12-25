import { useState } from "react";
import { View } from "react-native";
import { TouchableRipple, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";

import {
  RegistrationRequestSchema,
  type RegistrationRequest,
} from "../../../../packages/validation/src/platform/registration-request";
import Button from "@/src/components/ui/button";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { Text } from "@/src/components/ui/text";
import {
  PhoneNumberInput,
  TextArea,
  TextInput,
  textInputMode,
} from "@/src/components/ui/text-inputs";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { AuthScreen } from "@/src/components/auth/auth-screen";
import { Banner, IconTile } from "@/src/components/ui/design-kit";
import {
  CheckCircle2,
  Circle,
  HeartHandshake,
  PiggyBank,
} from "lucide-react-native";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { apiEndpoint } from "@/src/services/api";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

type Product = "EDIR" | "EQUB";
type Values = { name: string; description: string; phone: string };
type FieldName = keyof Values;
type RegistrationResponse = { requestId: string; status: "PENDING" };
type PendingRequestStatus = { pending: boolean };

const emptyValues: Values = { name: "", description: "", phone: "" };

function isRegistrationResponse(value: unknown): value is RegistrationResponse {
  if (typeof value !== "object" || value === null) return false;
  return (
    "requestId" in value &&
    typeof value.requestId === "string" &&
    "status" in value &&
    value.status === "PENDING"
  );
}

function isPendingRequestStatus(value: unknown): value is PendingRequestStatus {
  return (
    typeof value === "object" &&
    value !== null &&
    "pending" in value &&
    typeof value.pending === "boolean"
  );
}

function isPendingRegistrationConflict(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    "code" in value &&
    value.code === "PENDING_REGISTRATION_EXISTS"
  );
}

function responseError(payload: unknown, fallback: string) {
  if (
    typeof payload !== "object" ||
    payload === null ||
    !("message" in payload)
  ) {
    return fallback;
  }
  const { message } = payload;
  if (typeof message === "string" && message.trim()) return message;
  if (
    Array.isArray(message) &&
    message.every((item) => typeof item === "string")
  ) {
    return message.join(" ");
  }
  return fallback;
}

export default function Register() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [product, setProduct] = useState<Product>("EDIR");
  const [values, setValues] = useState<Values>(emptyValues);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<FieldName, string>>
  >({});
  const [pending, setPending] = useState(false);
  const [checkingPendingRequest, setCheckingPendingRequest] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [phoneInputKey, setPhoneInputKey] = useState(0);
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);

  const update = (field: FieldName, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    setError("");
    setSubmitted(false);
  };

  const submitRequest = async (request: RegistrationRequest) => {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch(`${apiEndpoint}/api/registration-requests`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(request),
      });
      if (!response.ok) {
        let payload: unknown;
        try {
          payload = await response.json();
        } catch {
          payload = null;
        }
        if (isPendingRegistrationConflict(payload)) {
          setFieldErrors((current) => ({
            ...current,
            phone: t(translateKey(en.auth.registration.pendingRequest)),
          }));
          return;
        }
        throw new Error(
          responseError(payload, t(translateKey(en.auth.registration.error))),
        );
      }
      const result: unknown = await response.json();
      if (!isRegistrationResponse(result)) {
        throw new Error(t(translateKey(en.auth.registration.error)));
      }
      setSubmitted(true);
      setValues(emptyValues);
      setFieldErrors({});
      setPhoneInputKey((current) => current + 1);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : t(translateKey(en.auth.registration.error)),
      );
    } finally {
      setPending(false);
    }
  };

  const requestConfirmation = async () => {
    if (pending || checkingPendingRequest) return;
    const parsed = RegistrationRequestSchema.safeParse({
      product,
      name: values.name,
      ...(values.description.trim() ? { description: values.description } : {}),
      phone: values.phone,
    });

    if (!parsed.success) {
      const nextErrors: Partial<Record<FieldName, string>> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === "name") {
          const trimmedName = values.name.trim();
          nextErrors.name = !trimmedName
            ? translateKey(en.auth.registration.validation.nameRequired)
            : trimmedName.length < 2
              ? translateKey(en.auth.registration.validation.nameMin)
              : translateKey(en.auth.registration.validation.text);
        } else if (field === "description") {
          nextErrors.description = translateKey(
            en.auth.registration.validation.text,
          );
        } else if (field === "phone") {
          nextErrors.phone = translateKey(
            en.auth.registration.validation.phone,
          );
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    const request = parsed.data;
    setCheckingPendingRequest(true);
    setError("");
    try {
      const response = await fetch(
        `${apiEndpoint}/api/registration-requests/pending-status`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ phone: request.phone }),
        },
      );
      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
      if (!response.ok) {
        throw new Error(
          responseError(payload, t(translateKey(en.auth.registration.error))),
        );
      }
      if (!isPendingRequestStatus(payload)) {
        throw new Error(t(translateKey(en.auth.registration.error)));
      }
      if (payload.pending) {
        setFieldErrors((current) => ({
          ...current,
          phone: t(translateKey(en.auth.registration.pendingRequest)),
        }));
        return;
      }
      setFieldErrors((current) => ({ ...current, phone: undefined }));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : t(translateKey(en.auth.registration.error)),
      );
      return;
    } finally {
      setCheckingPendingRequest(false);
    }

    const requestProduct = t(request.product);
    openConfirmationModal({
      title: t(translateKey(en.common.confirmation)),
      content: t(translateKey(en.auth.registration.confirmationMessage), {
        product: requestProduct,
        name: request.name,
      }),
      okButtonText: translateKey(en.auth.registration.confirmSubmit),
      cancelButtonText: translateKey(en.common.cancel),
      onOk: () => {
        void submitRequest(request);
      },
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  };

  const productName = product === "EDIR" ? t("EDIR") : t("EQUB");

  return (
    <AuthScreen
      title={translateKey(en.auth.registration.title)}
      description={translateKey(
        en.auth.registration.description,
        "auth.registration.description",
      )}
      compact
      footer={
        <>
          <Button
            title={
              checkingPendingRequest
                ? translateKey(en.auth.registration.checkingPendingRequest)
                : pending
                  ? translateKey(en.auth.registration.submitting)
                  : t(translateKey(en.auth.registration.submit), {
                      product: productName,
                    })
            }
            onPress={requestConfirmation}
            loading={pending || checkingPendingRequest}
            disabled={pending || checkingPendingRequest}
            style={{
              marginTop: 0,
              marginBottom: 0,
              borderRadius: 14,
              backgroundColor: colors.primary,
            }}
            contentStyle={{ height: 52 }}
            labelStyle={{
              lineHeight: scale(19),
              fontSize: scale(14),
              fontFamily: "PlusJakartaSansSemiBold",
            }}
          />

          <View
            style={{
              flexDirection: "row",
              justifyContent: "center",
              alignItems: "center",
              marginTop: 12,
            }}
          >
            <Text
              style={{ color: colors.onSurfaceVariant, fontSize: scale(13) }}
            >
              {translateKey(en.auth.registration.alreadyRegistered)}{" "}
            </Text>
            <TouchableOpacity
              onPress={() => router.replace("/(auth)/login")}
              accessibilityRole="link"
            >
              <Text
                style={{
                  color: colors.primary,
                  fontFamily: "PlusJakartaSansSemiBold",
                  fontSize: scale(13),
                }}
              >
                {translateKey(en.auth.registration.signIn)}
              </Text>
            </TouchableOpacity>
          </View>
        </>
      }
    >
      <View
        accessibilityRole="tablist"
        style={{ flexDirection: "row", gap: 10, marginBottom: 16 }}
      >
        {(["EDIR", "EQUB"] as const).map((option) => {
          const selected = product === option;
          return (
            <TouchableRipple
              key={option}
              onPress={() => {
                setProduct(option);
                setSubmitted(false);
                setError("");
              }}
              disabled={pending || checkingPendingRequest}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              borderless
              style={{
                flex: 1,
                padding: 14,
                borderRadius: 16,
                borderWidth: selected ? 2 : 1,
                borderColor: selected ? colors.primary : colors.outlineVariant,
                backgroundColor: selected
                  ? colors.secondaryContainer
                  : colors.surface,
              }}
            >
              <View style={{ gap: 10 }}>
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <IconTile
                    icon={option === "EDIR" ? HeartHandshake : PiggyBank}
                    tone={selected ? "primary" : "neutral"}
                    size={36}
                  />
                  {selected ? (
                    <CheckCircle2 size={scale(20)} color={colors.primary} />
                  ) : (
                    <Circle size={scale(20)} color={colors.outline} />
                  )}
                </View>
                <Text
                  disableTranslation
                  style={{
                    color: selected ? colors.primary : colors.onSurface,
                    fontFamily: "PlusJakartaSansBold",
                    fontSize: scale(14),
                    letterSpacing: 1,
                  }}
                >
                  {option}
                </Text>
              </View>
            </TouchableRipple>
          );
        })}
      </View>

      {submitted && (
        <Banner
          tone="success"
          style={{ marginBottom: 16 }}
          message={t(translateKey(en.auth.registration.success), {
            product: productName,
            role: t(translateKey(en.auth.registration.chairperson)),
          })}
        />
      )}
      {!!error && (
        <Banner tone="danger" style={{ marginBottom: 16 }} message={error} />
      )}

      <TextInput
        value={values.name}
        onChangeText={(value) => update("name", value)}
        disabled={pending || checkingPendingRequest}
        label={t(translateKey(en.auth.registration.organizationName), {
          product: productName,
        })}
        maxLength={200}
        error={!!fieldErrors.name}
        errorMessage={fieldErrors.name}
        mode={textInputMode.OUTLINE}
        outlineStyle={{ borderRadius: 14, borderColor: colors.outline }}
        style={{ marginTop: 0, marginBottom: 0 }}
      />
      <TextArea
        value={values.description}
        onChangeText={(value) => update("description", value)}
        disabled={pending || checkingPendingRequest}
        label={t(translateKey(en.auth.registration.organizationDescription))}
        maxLength={1000}
        error={!!fieldErrors.description}
        errorMessage={fieldErrors.description}
        mode={textInputMode.OUTLINE}
        outlineStyle={{ borderRadius: 14, borderColor: colors.outline }}
        style={{ marginTop: 0, marginBottom: 0 }}
      />
      <PhoneNumberInput
        key={phoneInputKey}
        value={values.phone}
        onChangeText={(value) => update("phone", value)}
        disabled={pending || checkingPendingRequest}
        label={t(translateKey(en.auth.registration.chairpersonPhone))}
        includeCountryCode
        error={!!fieldErrors.phone}
        errorMessage={fieldErrors.phone}
        mode={textInputMode.OUTLINE}
        outlineStyle={{ borderRadius: 14, borderColor: colors.outline }}
        style={{ marginTop: 0, marginBottom: 0 }}
      />
    </AuthScreen>
  );
}
