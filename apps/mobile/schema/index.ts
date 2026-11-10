import { z } from "zod";
import { EthiopianPhoneSchema } from "../../../packages/validation/src/shared/workspace";

export const loginSchema = z.object({
  // Accepts either an email or a username - see looksLikeEmail in
  // app/(auth)/login.tsx, which picks signIn.email vs signIn.username based
  // on this same value, so it can't be constrained to email format here.
  emailOrUsername: z.string().nonempty({ message: "required" }),

  password: z
    .string()
    .nonempty({ message: "required" })
    .min(8, { message: "It must be at least 5 characters." })
    .regex(
      /^(?=.*[A-Z])(?=.*[a-zA-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?])[A-Za-z\d!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]{8,}$/,
      {
        message:
          "It must contain a capital letter, number & special character.",
      },
    ),
  rememberMe: z.boolean().optional(),
});
export type LoginForm = z.infer<typeof loginSchema>;

export const forgetPasswordSchema = z.object({
  email: z
    .string()
    .nonempty({ message: "required" })
    .email("Invalid email address"),
});

export type forgetPasswordForm = z.infer<typeof forgetPasswordSchema>;

export const setNewPasswordSchema = z
  .object({
    password: z
      .string()
      .nonempty({ message: "required" })
      .min(8, { message: "It must be at least 8 characters." })
      .regex(
        /^(?=.*[A-Z])(?=.*[a-zA-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?])[A-Za-z\d!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]{8,}$/,
        {
          message:
            "It must contain a capital letter, number & special character.",
        },
      ),
    confirmPassword: z.string().nonempty({ message: "required" }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export type SetNewPasswordForm = z.infer<typeof setNewPasswordSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().nonempty("required"),
    newPassword: z.string().nonempty("required"),
    confirmPassword: z.string().nonempty("required"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "New passwords do not match",
    path: ["confirmPassword"],
  });

export type ChangePasswordForm = z.infer<typeof changePasswordSchema>;

const credentialSetupPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .max(128, "Password must be no more than 128 characters.")
  .regex(/[A-Z]/, "Password must include an uppercase letter.")
  .regex(/[0-9]/, "Password must include a number.")
  .regex(/[^A-Za-z0-9\s]/, "Password must include a special character.");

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
