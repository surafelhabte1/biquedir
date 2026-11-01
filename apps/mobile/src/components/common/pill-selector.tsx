import React, { useState } from "react";
import { ScrollView, View } from "react-native";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";

type PillSelectorProps<T> = {
  items: T[];
  selectedItem: T;
  getItemId: (item: T) => string;
  getItemLabel: (item: T) => string;
  onItemSelect?: (item: T) => void | Promise<void>;
  containerClassName?: string;
};

export function PillSelector<T>({
  items,
  selectedItem,
  getItemId,
  getItemLabel,
  onItemSelect,
  containerClassName = "w-full",
}: PillSelectorProps<T>) {
  const [internalSelectedItem, setInternalSelectedItem] = useState<
    T | undefined
  >(selectedItem);

  const [isFiltering, setIsFiltering] = useState(false);

  const currentSelectedItem = selectedItem ?? internalSelectedItem;

  const selectedId = currentSelectedItem
    ? getItemId(currentSelectedItem)
    : undefined;

  const handleItemSelect = async (item: T) => {
    if (isFiltering) return;

    setInternalSelectedItem(item);
    setIsFiltering(true);

    try {
      await onItemSelect?.(item);
    } finally {
      setIsFiltering(false);
    }
  };

  return (
    <View className={containerClassName}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 10,
          gap: 10,
        }}
      >
        {items.map((item) => (
          <PillSelectorItem
            key={getItemId(item)}
            name={getItemLabel(item)}
            selected={getItemId(item) === selectedId}
            disabled={isFiltering}
            onPress={() => handleItemSelect(item)}
          />
        ))}
      </ScrollView>
    </View>
  );
}

type PillSelectorItemProps = {
  name: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
};

function PillSelectorItem({
  name,
  selected,
  disabled,
  onPress,
}: PillSelectorItemProps) {
  const { colors } = useTheme();

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      disabled={disabled}
      className="rounded-full justify-center items-center"
      style={{
        backgroundColor: selected ? colors.primary : colors.surfaceVariant,

        minWidth: scale(43),
        height: scale(28),

        paddingVertical: 6,
        paddingHorizontal: 14,
        borderRadius: 16,
      }}
    >
      <Text
        disableTranslation
        className="text-sm"
        style={{
          color: selected ? colors.surface : colors.onSurfaceVariant,
        }}
      >
        {name}
      </Text>
    </TouchableOpacity>
  );
}
