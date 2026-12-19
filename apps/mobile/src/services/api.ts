import {
  create,
  isCancel,
  type AxiosRequestConfig,
  type AxiosResponse,
} from "axios";
import { router } from "expo-router";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";

import { useUserStore } from "@/src/store/auth.store";
import { API_ENDPOINT } from "@/constants/constants";
import { authClient } from "@/lib/auth/auth-client";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_ENDPOINT || API_ENDPOINT
).replace(/\/+$/, "");

export const apiEndpoint = API_BASE_URL;

const api = create({
  baseURL: apiEndpoint,
});

type ApiRequestConfig = AxiosRequestConfig & {
  suppressGlobalErrorToast?: boolean;
};

function suppressGlobalErrorToast(config: unknown): boolean {
  return (
    typeof config === "object" &&
    config !== null &&
    "suppressGlobalErrorToast" in config &&
    config.suppressGlobalErrorToast === true
  );
}

// Request interceptor
api.interceptors.request.use(
  (config) => {
    // console.log("➡️ API REQUEST", {
    //   method: config.method?.toUpperCase(),
    //   url: `${config.baseURL}${config.url}`,
    //   params: config.params,
    //   data: config.data,
    // });

    return config;
  },
  (error) => {
    // console.error("❌ REQUEST SETUP ERROR", error);
    return Promise.reject(error);
  },
);

let isHandlingSessionExpiry = false;

// Response interceptor
api.interceptors.response.use(
  (response) => {
    console.log("✅ API RESPONSE", {
      status: response.status,
      url: `${response.config.baseURL}${response.config.url}`,
      data: response.data?.data ?? Object.keys(response.data ?? {}),
    });

    return response;
  },
  async (error) => {
    const status = error.response?.status;

    if (isCancel(error)) {
      return Promise.reject(error);
    }

    const suppressToast = suppressGlobalErrorToast(error.config);
    if (!suppressToast) {
      console.error("❌ API ERROR", {
        status,
        url: `${error.config?.baseURL}${error.config?.url}`,
        data: error.response?.data,
        message: error.message,
      });
    }

    if (status === 401 && !isHandlingSessionExpiry) {
      isHandlingSessionExpiry = true;

      try {
        await authClient.signOut();
        await useUserStore.getState().clearPersistedUserData();
      } finally {
        Toast.show({
          type: "error",
          text1: error.message,
          text2: getErrorMessage(
            error,
            translateKey(en.common.pleaseSignInAgain),
          ),
        });
        router.replace("/(auth)/login");
        isHandlingSessionExpiry = false;
      }
    } else if (!suppressToast) {
      Toast.show({
        type: "error",
        text1: translateKey(
          en.auth.login.error.title,
          "auth.login.error.title",
        ),
        text2: getErrorMessage(
          error,
          translateKey(en.common.unknownErrorOccured),
        ),
      });
    }

    return Promise.reject(error);
  },
);

// Non-hook request path, so callers outside React (e.g. the cart zustand
// store, which many disconnected components read/mutate directly rather
// than through react-query) can still make authenticated API calls.
// useUserStore.getState() reads the current token without subscribing,
// which is exactly what's needed for a one-off imperative call.
export const apiRequestWithResponse = async <T>(
  url: string,
  options?: ApiRequestConfig,
): Promise<AxiosResponse<T>> => {
  const userData = useUserStore.getState().userData;
  const normalizedUrl = url.replace(/^\/+/, "");
  if (!normalizedUrl || normalizedUrl.startsWith("?")) {
    throw new Error(
      "API request path is missing; refusing to call the API root.",
    );
  }

  const isFormData =
    typeof FormData !== "undefined" && options?.data instanceof FormData;

  const { headers: optionHeaders, ...restOptions } = options ?? {};
  const sessionCookie = await authClient.getCookie();
  if (
    __DEV__ &&
    normalizedUrl === "api/platform/workspace-resolution"
  ) {
    console.info("[AUTH DIAGNOSTIC] Workspace resolution request", {
      cookieHeaderPresent: Boolean(sessionCookie),
      bearerTokenPresent: Boolean(userData?.token),
    });
  }

  const response = await api.request<T>({
    url: `/${normalizedUrl}`,
    headers: {
      ...(isFormData
        ? { "Content-Type": "multipart/form-data" }
        : { "Content-Type": "application/json" }),

      ...(userData?.token
        ? { Authorization: `Bearer ${userData?.token}` }
        : {}),

      ...(sessionCookie ? { Cookie: sessionCookie } : {}),

      ...optionHeaders,
    },
    ...restOptions,
  });

  return response;
};

export const apiRequest = async <T>(
  url: string,
  options?: ApiRequestConfig,
): Promise<T> => {
  const response = await apiRequestWithResponse<T>(url, options);
  return response.data;
};

export const getData = <T>(url: string, signal?: AbortSignal) => {
  return apiRequest<T>(url, { signal });
};

export const postData = <T>(
  url: string,
  body: unknown,
  method = "POST",
  signal?: AbortSignal,
) =>
  apiRequest<T>(url, {
    method,
    data:
      typeof FormData !== "undefined" && body instanceof FormData
        ? body
        : JSON.stringify(body, (_, value) =>
            value === undefined ? null : value,
          ),
    signal,
  });

export const useApi = () => {
  return {
    getData,
    postData,
    apiRequest,
  };
};
