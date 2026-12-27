import Button, { buttonMode } from "@/src/components/ui/button";
import { TextInput } from "@/src/components/ui/text-inputs";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  forwardRef,
  ReactElement,
  ReactNode,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { Controller, FieldPath, FieldValues, useForm } from "react-hook-form";
import { isAxiosError } from "axios";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useTheme } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Index as AppHeader } from "@/src/components/common/header";

import {
  defaultModalProps,
  useModalStore,
  ModalPropsType,
} from "@/src/store/modal.store";
import { useUserStore } from "@/src/store/auth.store";
import { useApiMutation } from "@/src/hooks/useApi";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { router } from "expo-router";
import { ListFilter } from "lucide-react-native";
import { Text } from "../ui/text";
import { scale } from "react-native-size-matters";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export type FieldConfig<T extends FieldValues> = {
  name: FieldPath<T>;
  element: React.ComponentType<any>;
  props?: Record<string, any>;
  className?: string;
  // Conditional visibility, e.g. only show `legalName` when `customerType`
  // is Business/Government (see apps/web's FormFieldConfig for the pattern
  // this mirrors). Purely presentational - actual required/optional
  // validation still needs to live in the zod schema.
  dependsOn?: FieldPath<T>;
  showIf?: (dependentValue: any) => boolean;
  disabledDependsOn?: FieldPath<T>;
  disabledIf?: (dependentValue: any) => boolean;
};
export type FormWrapperProps<T extends FieldValues> = {
  defaultValues: T;
  schema: any;
  onSuccess: () => void;
  onError: (error: any) => void;
  fields: FieldConfig<T>[];
  buttonTitle: string;
  cancelButtonTitle?: string;
  onCancel?: () => void;
  onGoBack?: () => void;
  /** Put the back action in the header instead of a footer "Go back" button. */
  backInHeader?: boolean;
  buttonTitleStyle?: Record<string, any>;
  topElement?: ReactElement;
  bottomElement?: ReactElement | null | undefined;
  columns?: number;
  data?: Partial<T> | undefined;
  isEdit?: boolean;
  apiEndpoint?: string;
  onSubmit?: (value: T) => void;
  loading?: boolean;
  disabled?: boolean;
  onValuesChange?: (values: T) => void;
  headerTitle: string | ReactElement;
  headerRight?: ReactNode;
  headerShown?: boolean;
  /** @deprecated Form actions are always rendered in the footer. */
  submitButtonPosition?: "header" | "footer";
  keyboardAvoidingEnabled?: boolean;
  embedded?: boolean;
  formatFieldError?: (message: string) => string;
  /** Screen colour behind the fields; defaults to the surface colour. */
  backgroundColor?: string;
  /** Side padding of the fields and footer; defaults to 16. */
  horizontalPadding?: number;
};

export type FormWrapperRef<T extends FieldValues> = {
  setValue: <K extends FieldPath<T>>(name: K, value: T[K]) => void;
  reset: (values: T) => void;
};

export const FormWrapper = forwardRef(function FormWrapper<
  T extends FieldValues,
>(
  {
    defaultValues,
    schema,
    onSuccess,
    onError,
    fields,
    buttonTitle = translateKey(en.common.save, "common.save"),
    cancelButtonTitle,
    onCancel,
    onGoBack,
    backInHeader = false,
    buttonTitleStyle,
    topElement,
    bottomElement,
    columns = 1,
    apiEndpoint,
    isEdit,
    data,
    onSubmit,
    loading = false,
    disabled = false,
    onValuesChange,
    headerTitle,
    headerRight,
    headerShown = true,
    keyboardAvoidingEnabled = true,
    embedded = false,
    formatFieldError,
    backgroundColor,
    horizontalPadding = 16,
  }: FormWrapperProps<T>,
  ref: React.ForwardedRef<FormWrapperRef<T>>,
) {
  const [isloading, setIsLoading] = useState(loading);
  useUserStore((state) => state);
  const { setModalProps } = useModalStore((state) => state);

  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const { control, handleSubmit, reset, setValue, watch, formState } =
    useForm<T>({
      resolver: zodResolver(schema),
      defaultValues: defaultValues as any,
    });

  useEffect(() => {
    const subscription = watch((values) => {
      onValuesChange?.(values);
    });
    return () => subscription.unsubscribe();
  }, [onValuesChange, watch]);

  useImperativeHandle(ref, () => ({
    setValue: (name, value) => {
      setValue(name, value);
    },
    reset: (values) => reset(values),
  }));

  // Hide fields whose `showIf` fails against the current value of the field
  // they depend on (e.g. customerType).
  const visibleFields = fields.filter((field) => {
    if (!field.showIf) return true;
    const dependentValue = field.dependsOn ? watch(field.dependsOn) : undefined;
    return field.showIf(dependentValue);
  });

  // Clear a field's value whenever the field it depends on changes - this
  // also covers showIf-hidden fields, so switching customerType away from
  // Business doesn't leave a stale legalName/tin behind in the payload.
  const prevDependentValues = useRef<Record<string, any>>({});

  useEffect(() => {
    fields.forEach((field) => {
      if (!field.dependsOn) return;

      const currentValue = watch(field.dependsOn);
      const prevValue = prevDependentValues.current[field.dependsOn];

      if (prevValue !== undefined && prevValue !== currentValue) {
        // Only re-check once the form has been submitted; validating the
        // freshly cleared value earlier shows an error before the user has
        // had a chance to fill it in, and nothing clears it until submit.
        setValue(field.name, "" as any, {
          shouldValidate: formState.isSubmitted,
        });
      }

      prevDependentValues.current[field.dependsOn] = currentValue;
    });
  });

  // Update endpoints look like "<collection>/:id"; strip the id so the
  // mutation invalidates the collection's list query (see useApiMutation),
  // not just the single-item path nothing else ever queries by.
  const collectionEndpoint = isEdit
    ? apiEndpoint?.substring(0, apiEndpoint?.lastIndexOf("/"))
    : apiEndpoint;

  const { mutate, isPending } = useApiMutation(
    [collectionEndpoint ?? ""],
    apiEndpoint ?? "",
    isEdit ? "PUT" : "POST",
  );

  const submit = async (values: any) => {
    const payload = {
      ...values,
      ...data,
    };

    if (onSubmit) {
      onSubmit(values);
    } else {
      mutate(
        { body: payload },
        {
          onSuccess: () => {
            Toast.show({
              type: "success",
              text1: translateKey(en.common.success),
              text2: isEdit ? "Updated successfully." : "Created successfully.",
            });
            onSuccess();
            setTimeout(() => {
              router.back();
            }, 100);
          },
          onError: (error: any) => {
            onError(error);
            Toast.show({
              type: "error",
              text1: translateKey(
                en.auth.login.error.title,
                "auth.login.error.title",
              ),
              text2: getErrorMessage(
                error,
                isAxiosError(error) && error.response?.status === 403
                  ? "You don't have permission to do this."
                  : "Something went wrong",
              ),
            });
          },
        },
      );
    }
  };

  useEffect(() => {
    setModalProps((prev: ModalPropsType) => ({
      ...defaultModalProps,
      show: isPending,
      loadingText: isEdit ? "Saving..." : "Creating...",
    }));
  }, [isEdit, isPending, setModalProps]);

  useEffect(() => {
    return () => {
      setModalProps((prev: ModalPropsType) => ({
        ...defaultModalProps,
        show: false,
      }));
    };
  }, [setModalProps]);

  const ContentContainer = embedded ? View : ScrollView;
  const showSeparateActionRows = headerShown && Boolean(onCancel);
  const backButton =
    headerShown && !backInHeader ? (
      <Button
        title={translateKey(en.common.goBack)}
        onPress={onGoBack ?? (() => router.back())}
        mode={buttonMode.OUTLINE}
        tranparent
        textColor={colors.primary}
        style={{ flex: 1, minWidth: 0, marginBottom: 0 }}
        labelStyle={{ fontSize: scale(12) }}
      />
    ) : null;
  const cancelButton = onCancel ? (
    <Button
      title={
        cancelButtonTitle ?? translateKey(en.common.cancel, "common.cancel")
      }
      onPress={onCancel}
      mode={buttonMode.OUTLINE}
      tranparent
      textColor={colors.primary}
      disabled={disabled || loading || isloading}
      style={{ flex: 1, minWidth: 0, marginBottom: 0 }}
      labelStyle={{ fontSize: scale(12) }}
    />
  ) : null;
  const saveButton = (
    <Button
      title={buttonTitle}
      labelStyle={{ ...buttonTitleStyle, fontSize: scale(12) }}
      onPress={() => {
        void handleSubmit(async (values) => {
          await submit(values);
        })();
      }}
      loading={loading || isloading}
      disabled={disabled || loading || isloading}
      style={
        showSeparateActionRows
          ? { width: "100%", marginBottom: 0 }
          : { flex: 1, minWidth: 0, marginBottom: 0 }
      }
    />
  );

  return (
    <KeyboardAvoidingView
      style={{
        flex: embedded ? undefined : 1,
        backgroundColor: backgroundColor ?? colors.surface,
      }}
      enabled={keyboardAvoidingEnabled && !embedded}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? insets.top : 0}
    >
      {headerShown && (
        <AppHeader
          title={headerTitle}
          showBackIcon={backInHeader}
          onBackPress={backInHeader ? onGoBack : undefined}
          headerRight={headerRight}
          containerStyle={{
            paddingRight: 10,
          }}
        />
      )}
      <View style={{ flex: embedded ? undefined : 1 }}>
        <ContentContainer
          {...(embedded
            ? { style: { gap: 16, paddingTop: 8 } }
            : {
                style: { flex: 1 },
                contentContainerStyle: {
                  flexGrow: 1,
                  paddingHorizontal: horizontalPadding,
                  paddingTop: 10,
                  paddingBottom: 16,
                  gap: 16,
                },
                keyboardShouldPersistTaps: "handled" as const,
                showsVerticalScrollIndicator: false,
              })}
        >
          {topElement ?? null}
          <View
            className={`grid gap-0 ${
              columns === 2 ? "md:grid-cols-2" : "md:grid-cols-1"
            }`}
          >
            {visibleFields.map((item: FieldConfig<T>, index: number) => {
              const disabledValue = item.disabledDependsOn
                ? watch(item.disabledDependsOn)
                : undefined;
              const dynamicallyDisabled =
                item.disabledIf?.(disabledValue) ?? false;
              return (
                <View
                  key={index}
                  className={`${item.className ?? ""} ${
                    item.className?.includes("w-full")
                      ? `md:col-span-${columns}`
                      : ""
                  }`}
                >
                  <Controller
                    key={item.name}
                    control={control}
                    name={item.name}
                    render={({ field, fieldState }) => {
                      const Field = item.element;

                      return (
                        <Field
                          {...item.props}
                          {...(dynamicallyDisabled ? { disabled: true } : {})}
                          value={field.value}
                          onChangeText={field.onChange}
                          error={!!fieldState.error}
                          errorMessage={
                            fieldState.error?.message
                              ? (formatFieldError?.(fieldState.error.message) ??
                                fieldState.error.message)
                              : undefined
                          }
                        />
                      );
                    }}
                  />
                </View>
              );
            })}
          </View>
          {bottomElement ?? null}
        </ContentContainer>
        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: colors.outlineVariant,
            backgroundColor: colors.surface,
            paddingHorizontal: embedded ? 0 : horizontalPadding,
            paddingTop: 12,
            paddingBottom: embedded ? 8 : 12,
            gap: 8,
          }}
        >
          {showSeparateActionRows ? (
            <View style={{ flexDirection: "row", gap: 8 }}>
              {backButton}
              {cancelButton}
            </View>
          ) : null}
          <View style={{ flexDirection: "row", gap: 8 }}>
            {!showSeparateActionRows ? backButton : null}
            {!showSeparateActionRows ? cancelButton : null}
            {saveButton}
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}) as <T extends FieldValues>(
  props: FormWrapperProps<T> & {
    ref?: React.ForwardedRef<FormWrapperRef<T>>;
  },
) => ReactElement;
