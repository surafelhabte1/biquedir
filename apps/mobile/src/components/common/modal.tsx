import { Index as Loading } from "@/src/components/common/loading";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { useModalStore, type ModalPropsType } from "@/src/store/modal.store";
import { useMemo, useState } from "react";
import { Modal, ScrollView, View } from "react-native";
import { Text } from "../ui/text";
import { TextInput } from "../ui/text-inputs";
import { Search, X } from "lucide-react-native";
import { useTheme } from "react-native-paper";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

export const Index = () => {
  const { colors } = useTheme();
  const modalProps = useModalStore((state) => state.modalProps);
  const closeModal = useModalStore((state) => state.closeModal);
  const isFullScreen = modalProps.fullScreen === true;

  const [searchQuery, setSearchQuery] = useState("");

  const searchConfig = modalProps.search;
  const showSearch = Boolean(searchConfig?.enabled);

  // Only the bare loading spinner (no custom content) should collapse to a
  // narrow dialog - basing this on showLoadingSpin instead meant any modal
  // that forgot to explicitly pass `showLoadingSpin: false` (it defaults to
  // true) got squashed to 30% width regardless of its actual content, and
  // an explicit widthPercent was silently ignored either way.
  const widthPercent = modalProps.content
    ? (modalProps.widthPercent ?? 90)
    : 50;

  const filteredData = useMemo(() => {
    if (!showSearch || !searchConfig?.data) {
      return searchConfig?.data;
    }

    const query = searchQuery.trim().toLowerCase();

    if (!query) {
      return searchConfig.data;
    }

    if (searchConfig.filterFn) {
      return searchConfig.data.filter((item) =>
        searchConfig.filterFn?.(item, query),
      );
    }

    let valueForItem: (item: any) => string;

    if (typeof searchConfig.filterKey === "function") {
      valueForItem = searchConfig.filterKey;
    } else if (typeof searchConfig.filterKey === "string") {
      valueForItem = (item: any) =>
        String(item?.[searchConfig.filterKey as string]);
    } else {
      valueForItem = (item: any) =>
        String(item?.title ?? item?.label ?? item?.name ?? "");
    }

    return searchConfig.data.filter((item) =>
      valueForItem(item).toLowerCase().includes(query),
    );
  }, [searchConfig, searchQuery, showSearch]);

  const searchResults = useMemo(() => {
    if (!showSearch || !searchConfig?.data || !searchConfig?.renderItem) {
      return null;
    }

    const items = filteredData ?? [];

    if (items.length === 0) {
      return (
        <View className="items-center py-4">
          <Text className="text-gray-500" variant="bodyMedium">
            {searchConfig.emptyText ?? translateKey(en.common.noResultsFound)}
          </Text>
        </View>
      );
    }

    return (
      <View>
        {items.map((item, index) => (
          <View
            key={
              searchConfig.keyExtractor
                ? searchConfig.keyExtractor(item, index)
                : `${index}`
            }
          >
            {searchConfig.renderItem && searchConfig.renderItem(item, index)}
          </View>
        ))}
      </View>
    );
  }, [filteredData, searchConfig, showSearch]);

  const contentNode =
    showSearch && searchConfig?.data && searchConfig?.renderItem
      ? searchResults
      : (modalProps.content ?? (
          <Loading
            showLoadingSpin={modalProps.showLoadingSpin}
            loadingText={modalProps.loadingText}
          />
        ));

  return (
    <View>
      <Modal
        visible={modalProps.show}
        animationType={modalProps.animationType ?? "fade"}
        transparent
        onShow={() => setSearchQuery("")}
        onRequestClose={
          modalProps.dismissable === false ? () => {} : closeModal
        }
        allowSwipeDismissal={false}
      >
        <View
          className={
            isFullScreen
              ? "flex-1"
              : "flex-1 items-center justify-center bg-[rgba(0,0,0,0.5)]"
          }
        >
          <View
            className={
              isFullScreen ? "flex-1" : "p-5 rounded-2xl !max-h-[50%]"
            }
            style={{
              ...(isFullScreen
                ? {
                    width: "100%",
                    height: "100%",
                    backgroundColor: colors.surface,
                  }
                : {
                    width: `${widthPercent}%`,
                    backgroundColor: colors.surface,
                  }),
            }}
          >
            {(modalProps.header?.show === true ||
              modalProps.header?.showCloseIcon === true) && (
              <View className="flex flex-row items-center justify-between">
                {modalProps.header?.show === true &&
                  (typeof modalProps.header.title === "string" ? (
                    <Text className="w-4/3" variant="titleMedium">
                      {modalProps.header.title}
                    </Text>
                  ) : (
                    modalProps.header.title
                  ))}

                {modalProps.header?.showCloseIcon === true && (
                  <TouchableOpacity
                    onPress={closeModal}
                    className="w-1/4 items-end"
                  >
                    <X size={18} color={colors.onSurfaceVariant} />
                  </TouchableOpacity>
                )}
              </View>
            )}

            {showSearch && (
              <View className="mt-3">
                <TextInput
                  placeholder={
                    searchConfig?.placeholder ?? translateKey(en.common.search)
                  }
                  left={() => <Search size={18} color="#6b7280" />}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  dense
                  className="!mb-0"
                />
              </View>
            )}

            {isFullScreen ? (
              contentNode
            ) : (
              <ScrollView
                className="mt-0"
                contentContainerStyle={{ paddingBottom: 8 }}
                keyboardShouldPersistTaps="handled"
              >
                {contentNode}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
};

export default Index;
