import { apiRequest } from "@/src/services/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  bylawBasePath,
  bylawQueryKey,
  type BylawChange,
  type BylawDocument,
  type BylawProduct,
  type BylawVersionItem,
} from "./types";

export type BylawScope = {
  product: BylawProduct;
  tenantId: string;
  workspaceId: string;
};

// The API answers `{ documentId: null }` when no rules are published yet.
export function useCurrentBylaw(scope: BylawScope, enabled = true) {
  return useQuery({
    queryKey: [...bylawQueryKey(scope.product, scope.tenantId, scope.workspaceId), "current"],
    queryFn: async () => {
      const data = await apiRequest<BylawDocument | { documentId: null } | null>(
        bylawBasePath(scope.product, scope.tenantId, scope.workspaceId),
      );
      return data?.documentId ? (data as BylawDocument) : null;
    },
    enabled: enabled && Boolean(scope.tenantId && scope.workspaceId),
    retry: false,
  });
}

export function useBylawVersions(scope: BylawScope, enabled = true) {
  return useQuery({
    queryKey: [...bylawQueryKey(scope.product, scope.tenantId, scope.workspaceId), "versions"],
    queryFn: async () => {
      const data = await apiRequest<{ versions?: BylawVersionItem[] }>(
        `${bylawBasePath(scope.product, scope.tenantId, scope.workspaceId)}/versions`,
      );
      return data?.versions ?? [];
    },
    enabled: enabled && Boolean(scope.tenantId && scope.workspaceId),
    retry: false,
  });
}

// Loads a past version plus, when there is a newer one, the diff against it
// and the newer version's articles (to show articles added afterwards).
export function useBylawVersionComparison(
  scope: BylawScope,
  versionId: string | null,
  nextVersionId: string | null,
) {
  const base = bylawBasePath(scope.product, scope.tenantId, scope.workspaceId);
  return useQuery({
    queryKey: [
      ...bylawQueryKey(scope.product, scope.tenantId, scope.workspaceId),
      "version",
      versionId,
      nextVersionId,
    ],
    queryFn: async () => {
      const version = await apiRequest<BylawDocument>(
        `${base}/versions/${encodeURIComponent(versionId!)}`,
      );
      if (!nextVersionId) {
        return { version, changes: [] as BylawChange[], nextArticles: [] };
      }
      try {
        const [diff, next] = await Promise.all([
          apiRequest<{ changes?: BylawChange[] }>(
            `${base}/compare?from=${encodeURIComponent(versionId!)}&to=${encodeURIComponent(nextVersionId)}`,
          ),
          apiRequest<BylawDocument>(
            `${base}/versions/${encodeURIComponent(nextVersionId)}`,
          ),
        ]);
        return {
          version,
          changes: diff?.changes ?? [],
          nextArticles: next?.articles ?? [],
        };
      } catch {
        return { version, changes: [] as BylawChange[], nextArticles: [] };
      }
    },
    enabled: Boolean(versionId && scope.tenantId && scope.workspaceId),
    retry: false,
  });
}

export function useInvalidateBylaw(scope: BylawScope) {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({
      queryKey: bylawQueryKey(scope.product, scope.tenantId, scope.workspaceId),
    });
}
