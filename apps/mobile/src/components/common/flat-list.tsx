import { Index as Loading } from "@/src/components/common/loading";
import {
  PaginatedResponse,
  useApiQuery,
  withQueryParam,
} from "@/src/hooks/useApi";
import { isAxiosError } from "axios";
import React, { ReactElement, useState } from "react";
import {
  FlatList as MainFlatList,
  ListRenderItem,
  RefreshControl,
  StyleProp,
  View,
  ViewStyle,
} from "react-native";
import { ActivityIndicator, useTheme } from "react-native-paper";
import { Text } from "../ui/text";
import { Index as TouchableOpacity } from "../ui/touchable-opacity";
import { EmptyState } from "./empty-state";
import { useUserStore } from "@/src/store/auth.store";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

export type FlatListProps<T> = {
  apiEndpoint?: string;
  data?: T[];
  header?: ReactElement | string | undefined;
  renderItem: ListRenderItem<T>;
  enableFetch?: boolean;
  emptyDataTitle: string | ReactElement;
  alternateRowStyle?: boolean;
  containerStyle?: ViewStyle;
  contentContainerStyle?: StyleProp<ViewStyle>;
  keyExtractor?: (item: T, index: number) => string;
  numColumns?: number;
  columnWrapperStyle?: ViewStyle;
  ItemSeparatorComponent?: React.ComponentType<any> | null;
  ListEmptyComponent?: React.ReactElement | null;
  ListFooterComponent?: React.ReactElement | null;
  refreshControl?: React.ReactElement;
  ListFooter?: ReactElement;
  keyboardShouldPersistTaps?: "always" | "never" | "handled";
  keyboardDismissMode?: "none" | "on-drag" | "interactive";
  onLoading?: (value: boolean) => void;
  loadingText?: string;
  // Starting page size - grows by limitStep each time "Load more" is
  // pressed, so apiEndpoint never needs to hardcode a limit
  // (or a page - the API defaults that to 1, and this never asks for
  // anything else).
  limit?: number;
  limitStep?: number;
};

const DEFAULT_LIMIT = 10;
const DEFAULT_LIMIT_STEP = 10;

const FlatList = <T,>({
  apiEndpoint,
  data,
  header,
  renderItem,
  enableFetch,
  emptyDataTitle,
  alternateRowStyle = true,
  containerStyle,
  contentContainerStyle,
  keyExtractor,
  numColumns,
  columnWrapperStyle,
  ItemSeparatorComponent,
  ListEmptyComponent,
  ListFooterComponent,
  refreshControl,
  ListFooter,
  keyboardShouldPersistTaps = "never",
  keyboardDismissMode = "none",
  loadingText,
  limit,
  limitStep = DEFAULT_LIMIT_STEP,
}: FlatListProps<T>) => {
  const { colors } = useTheme();
  const initialLimit = limit ?? DEFAULT_LIMIT;

  const { userData } = useUserStore((state) => state);
  // const { tenantId } = useTenant();
  const tenantId: string = "";

  const shouldFetch =
    enableFetch &&
    !!apiEndpoint &&
    data === undefined &&
    Boolean(userData?.token && tenantId);

  const [limitState, setLimitState] = useState({
    apiEndpoint,
    initialLimit,
    value: initialLimit,
  });

  // A new base endpoint should start at the initial limit without resetting
  // state synchronously from an effect.
  const currentLimit =
    limitState.apiEndpoint === apiEndpoint &&
    limitState.initialLimit === initialLimit
      ? limitState.value
      : initialLimit;

  const paginatedEndpoint = apiEndpoint
    ? withQueryParam(apiEndpoint, "limit", currentLimit)
    : "";

  const {
    data: fetchedData,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useApiQuery<PaginatedResponse<T>>(
    [paginatedEndpoint],
    paginatedEndpoint,
    shouldFetch,
    true,
  );

  const listData = data ?? fetchedData?.data ?? [];
  const listError = data !== undefined ? undefined : error;
  // isLoading is only true before there's any data at all (including
  // placeholder data) - a limit bump or manual refresh keeps the previous
  // list visible via placeholderData, so only isFetching flips for those.
  const listLoading = data !== undefined ? false : isLoading;

  const [refreshing, setRefreshing] = useState(false);
  const isLoadingMore =
    data === undefined && isFetching && !isLoading && !refreshing;
  const hasMore =
    data === undefined &&
    !!fetchedData &&
    listData.length < fetchedData.meta.total;

  const handleLoadMore = () => {
    if (shouldFetch && hasMore && !isFetching) {
      setLimitState((previous) => {
        const previousLimit =
          previous.apiEndpoint === apiEndpoint &&
          previous.initialLimit === initialLimit
            ? previous.value
            : initialLimit;

        return {
          apiEndpoint,
          initialLimit,
          value: previousLimit + limitStep,
        };
      });
    }
  };

  const handleRefresh = async () => {
    if (!shouldFetch) return;
    setRefreshing(true);
    try {
      await refetch();
    } finally {
      setRefreshing(false);
    }
  };

  const renderItemWithRowStyle: ListRenderItem<T> = (info) => {
    if (!alternateRowStyle) {
      return renderItem(info);
    }

    const element = renderItem(info);
    const isOdd = info.index % 2 === 1;
    const rowStyle = {
      backgroundColor: isOdd ? colors.primary : colors.surface,
      color: isOdd ? colors.onPrimary : colors.onSurface,
    };

    if (React.isValidElement(element)) {
      const elementAny = element as React.ReactElement<any>;
      const mergedStyle = [elementAny.props?.style, rowStyle].filter(Boolean);

      return React.cloneElement(elementAny, {
        style: mergedStyle,
      });
    }

    return <View style={rowStyle}>{element}</View>;
  };

  return (
    <View
      className={`flex-1`}
      style={[
        {
          flex: 1,
        },
        containerStyle,
      ]}
    >
      {listLoading ? (
        <>
          <Loading
            loadingText={loadingText}
            showLoadingSpin
            spinnerSize="large"
          />
        </>
      ) : listError ? (
        <View className="flex-1 items-center justify-center px-4">
          <Text className="text-center" variant="bodyLarge">
            {isAxiosError(listError) && listError.response?.status === 403
              ? "You don't have permission to view this."
              : listError instanceof Error
                ? listError.message
                : translateKey(en.common.failedToLoad)}
          </Text>
        </View>
      ) : (
        <>
          <MainFlatList<T>
            data={listData}
            numColumns={numColumns}
            keyboardShouldPersistTaps={keyboardShouldPersistTaps}
            keyboardDismissMode={keyboardDismissMode}
            renderItem={renderItemWithRowStyle}
            keyExtractor={
              keyExtractor ?? ((item: any, index) => item.id || `${index}`)
            }
            columnWrapperStyle={columnWrapperStyle}
            ItemSeparatorComponent={ItemSeparatorComponent}
            ListHeaderComponent={
              header ? (
                <View style={{ marginBottom: 12 }}>
                  {typeof header === "string" ? (
                    <Text className="font-bold" variant="headlineSmall">
                      {header}
                    </Text>
                  ) : (
                    header
                  )}
                </View>
              ) : undefined
            }
            contentContainerStyle={[
              {
                paddingBottom: 20,
                flexGrow: listData?.length > 0 ? 1 : 0,
              },
              contentContainerStyle,
            ]}
            ListEmptyComponent={
              ListEmptyComponent ?? (
                <View
                  style={{
                    paddingVertical: 20,
                  }}
                >
                  <EmptyState message={emptyDataTitle} />
                </View>
              )
            }
            showsVerticalScrollIndicator={false}
            initialNumToRender={8}
            maxToRenderPerBatch={10}
            windowSize={7}
            removeClippedSubviews
            extraData={isFetching}
            refreshControl={
              refreshControl ??
              (shouldFetch ? (
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={handleRefresh}
                  tintColor={colors.primary}
                  colors={[colors.primary]}
                />
              ) : undefined)
            }
            ListFooterComponent={
              ListFooterComponent ??
              (isLoadingMore ? (
                <View style={{ paddingVertical: 16 }}>
                  <ActivityIndicator size="small" color={colors.primary} />
                </View>
              ) : shouldFetch && hasMore ? (
                <TouchableOpacity
                  onPress={handleLoadMore}
                  style={{
                    alignSelf: "center",
                    backgroundColor: colors.primary,
                    borderRadius: 8,
                    marginVertical: 16,
                    paddingHorizontal: 16,
                    paddingVertical: 10,
                  }}
                >
                  <Text style={{ color: colors.onPrimary }}>
                    {translateKey(en.common.loadMore)}
                  </Text>
                </TouchableOpacity>
              ) : undefined)
            }
          />
          {ListFooter}
        </>
      )}
    </View>
  );
};

export default FlatList;
