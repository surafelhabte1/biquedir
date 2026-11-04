// eslint-disable-next-line import/no-unresolved
import { expoClient } from "@better-auth/expo/client";
// eslint-disable-next-line import/no-unresolved
import {
  emailOTPClient,
  inferAdditionalFields,
  usernameClient,
} from "better-auth/client/plugins";
// eslint-disable-next-line import/no-unresolved
import { createAuthClient } from "better-auth/react";
import * as SecureStore from "expo-secure-store";
import { fetch } from "expo/fetch";
import { API_ENDPOINT } from "@/constants/constants";

export const authClient = createAuthClient({
  baseURL: `${API_ENDPOINT}/api/auth`,
  fetch,
  fetchOptions: {
    credentials: "include",
  },
  plugins: [
    expoClient({
      scheme: "biquedir",
      storagePrefix: "BOS",
      storage: SecureStore,
    }),
    emailOTPClient(),
    usernameClient(),
    // Mobile can't import the server's `auth` instance (it pulls in
    // Nest/Prisma), so the additional user fields it registers - just
    // `phone` for now, see apps/api/lib/auth.ts's `user.additionalFields` -
    // are declared here by hand to keep updateUser()'s types in sync.
    inferAdditionalFields({
      user: {
        phone: { type: "string", required: false },
      },
    }),
  ],
});

export const {
  signIn,
  signUp,
  useSession,
  signOut,
  sendVerificationEmail,
  changePassword,
  changeEmail,
  updateUser,
  requestPasswordReset,
  verifyEmail,
  getSession,
  resetPassword,
  forgetPassword,
  emailOtp,
} = authClient;
