import { useApi } from "@/src/services/api";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import axios from "axios";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export type PaginatedResponse<T> = {
  data: T[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
};

// Replaces an existing "key=<value>" in the URL, or appends one if it's
// not there yet - lets FlatList own `limit` as real state (growing it on
// onEndReached) instead of every feature hardcoding a fixed page size into
// its apiEndpoint template.
export const withQueryParam = (url: string, key: string, value: number) => {
  const pattern = new RegExp(`([?&])${key}=\\d+`);
  return pattern.test(url)
    ? url.replace(pattern, `$1${key}=${value}`)
    : `${url}${url.includes("?") ? "&" : "?"}${key}=${value}`;
};

export const useApiQuery = <T>(
  key: string[],
  url: string,
  enabled: boolean = true,
  // FlatList bumps `limit` and refetches under a new queryKey each time it
  // hits the end of the list - without this, react-query would blank the
  // list back to empty/loading for the moment between that key changing
  // and the bigger response coming back. With it, the previous (shorter)
  // list just keeps showing until the longer one is ready.
  keepPrevious: boolean = false,
) => {
  const { getData } = useApi();

  return useQuery<T>({
    queryKey: key,
    queryFn: ({ signal }) => getData<T>(url, signal),
    enabled,
    placeholderData: keepPrevious ? keepPreviousData : undefined,
    meta: {
      onError: (error: unknown) => {
        // A superseded request being canceled (new search input, a query
        // key change, navigating away) isn't a real failure - see
        // src/services/api.ts's response interceptor for why axios throws
        // its own cancellation error here instead of react-query silently
        // recognizing it as its own abort.
        if (axios.isCancel(error)) return;

        Toast.show({
          type: "error",
          text1: translateKey(en.auth.login.error.title, "auth.login.error.title"),
          text2: getErrorMessage(error, translateKey(en.common.anErrorOccurred)),
        });
      },
    },
  });
};

export const useApiMutation = <T>(
  keyToInvalidate: string[],
  url: string,
  method: "POST" | "PUT" | "DELETE" | "PATCH" = "POST",
) => {
  const { postData } = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: keyToInvalidate,
    mutationFn: ({
      body,
      signal,
    }: {
      body: unknown | any;
      signal?: AbortSignal;
    }) => postData<T>(url, body, method, signal),
    onSuccess: (result: any) => {
      // List queries are cached under their full URL, query string and all
      // (e.g. "/tenant/x/product?page=1&limit=20&..."), while a create/update
      // mutation only knows the bare resource path (e.g. "/tenant/x/product"
      // or "/tenant/x/product/:id"). An exact queryKey match would never hit
      // those list queries, so invalidate anything whose base path (before
      // the "?") matches one of the given keys instead.
      queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey[0];
          return (
            typeof key === "string" &&
            keyToInvalidate.some((base) => key.split("?")[0] === base)
          );
        },
      });
      Toast.show({
        type: "success",
        text1: translateKey(en.common.success),
        text2:
          result?.message ??
          (method === "DELETE"
            ? "Data deleted successfully."
            : "Data saved successfully."),
      });
    },
    onError: (error: any) => {
      Toast.show({
        type: "error",
        text1: translateKey(en.auth.login.error.title, "auth.login.error.title"),
        text2: getErrorMessage(error, translateKey(en.common.anErrorOccurred)),
      });
    },
  });
};
