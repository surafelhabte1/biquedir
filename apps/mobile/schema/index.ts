import { z } from "zod";
import { EthiopianPhoneSchema } from "../../../packages/validation/src/shared/workspace";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export type LoginMethod = "email" | "phone";

export const loginSchema = (method: LoginMethod) =>
  z.object({
    identifier: z
      .string()
      .trim()
      .min(1, {
        message: translateKey(en.validation.required, "validation.required"),
      })
      .refine(
        (identifier) =>
          !identifier ||
          (method === "email"
            ? z.string().email().safeParse(identifier).success
            : EthiopianPhoneSchema.safeParse(identifier).success),
        {
          message:
            method === "email"
              ? translateKey(en.common.invalidEmailAddress)
              : translateKey(
                  en.auth.login.invalidPhone,
                  "auth.login.invalidPhone",
                ),
        },
      ),
    password: z
      .string()
      .nonempty({
        message: translateKey(en.validation.required, "validation.required"),
      })
      .min(8, {
        message: translateKey(
          en.validation.passwordMin,
          "validation.passwordMin",
        ),
      })
      .regex(
        /^(?=.*[A-Z])(?=.*[a-zA-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?])[A-Za-z\d!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]{8,}$/,
        {
          message: translateKey(
            en.validation.passwordComplexity,
            "validation.passwordComplexity",
          ),
        },
      ),
    rememberMe: z.boolean().optional(),
  });
export type LoginForm = z.infer<ReturnType<typeof loginSchema>>;

export const forgetPasswordSchema = z.object({
  email: z
    .string()
    .nonempty({ message: translateKey(en.validation.required) })
    .email(translateKey(en.common.invalidEmailAddress)),
});

export type forgetPasswordForm = z.infer<typeof forgetPasswordSchema>;

export const setNewPasswordSchema = z
  .object({
    password: z
      .string()
      .nonempty({
        message: translateKey(en.validation.required, "validation.required"),
      })
      .min(8, {
        message: translateKey(
          en.validation.newPasswordMin,
          "validation.newPasswordMin",
        ),
      })
      .regex(
        /^(?=.*[A-Z])(?=.*[a-zA-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?])[A-Za-z\d!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]{8,}$/,
        {
          message: translateKey(
            en.validation.passwordComplexity,
            "validation.passwordComplexity",
          ),
        },
      ),
    confirmPassword: z
      .string()
      .nonempty({
        message: translateKey(en.validation.required, "validation.required"),
      }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: translateKey(
      en.validation.passwordMismatch,
      "validation.passwordMismatch",
    ),
    path: ["confirmPassword"],
  });

export type SetNewPasswordForm = z.infer<typeof setNewPasswordSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().nonempty(translateKey(en.validation.required)),
    newPassword: z.string().nonempty(translateKey(en.validation.required)),
    confirmPassword: z.string().nonempty(translateKey(en.validation.required)),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: translateKey(en.common.newPasswordsDoNotMatch),
    path: ["confirmPassword"],
  });

export type ChangePasswordForm = z.infer<typeof changePasswordSchema>;

const credentialSetupPasswordSchema = z
  .string()
  .min(
    8,
    translateKey(
      en.auth.forgotPassword.validation.passwordMin,
      "auth.forgotPassword.validation.passwordMin",
    ),
  )
  .max(
    128,
    translateKey(
      en.auth.forgotPassword.validation.passwordMax,
      "auth.forgotPassword.validation.passwordMax",
    ),
  )
  .regex(
    /[A-Z]/,
    translateKey(
      en.auth.forgotPassword.validation.passwordUppercase,
      "auth.forgotPassword.validation.passwordUppercase",
    ),
  )
  .regex(
    /[0-9]/,
    translateKey(
      en.auth.forgotPassword.validation.passwordNumber,
      "auth.forgotPassword.validation.passwordNumber",
    ),
  )
  .regex(
    /[^A-Za-z0-9\s]/,
    translateKey(
      en.auth.forgotPassword.validation.passwordSpecial,
      "auth.forgotPassword.validation.passwordSpecial",
    ),
  );

export const credentialOtpRequestSchema = z.strictObject({
  phone: EthiopianPhoneSchema,
});

export const credentialOtpVerifySchema = z.strictObject({
  phone: EthiopianPhoneSchema,
  code: z.string().regex(/^\d{6}$/),
});

export const credentialSetupCompleteSchema = z.strictObject({
  phone: EthiopianPhoneSchema,
  token: z.uuid(),
  password: credentialSetupPasswordSchema,
});
