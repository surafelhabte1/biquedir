import {
  SegmentedButtons as MainSegmentedButtons,
  useTheme,
} from "react-native-paper";
import { scale } from "react-native-size-matters";
import { Text } from "../ui/text";

type ButtonItem<T extends string> = {
  value: T;
  label: string;
};

type SegmentedButtonProps<T extends string> = {
  buttons: ButtonItem<T>[];
  value: T;
  label?: string;
  onValueChange: (value: T) => void;
  containerStyle?: React.ComponentProps<typeof MainSegmentedButtons>["style"]
};

export const SegmentedButtons = <T extends string>({
  buttons,
  value,
  onValueChange,
  label,
  containerStyle,
}: SegmentedButtonProps<T>) => {
  const { colors } = useTheme();

  const getStyle = (buttonValue: T, radiusDir: "Left" | "Right") => {
    const isSelected = value === buttonValue;

    return {
      checkedColor: colors.inverseSurface,
      uncheckedColor: colors.onSurfaceVariant,
      style: {
        marginHorizontal: scale(4),
        borderRadius: 50,
        [`borderBottom${radiusDir}Radius`]: 50,
        [`borderTop${radiusDir}Radius`]: 50,
        backgroundColor: isSelected ? colors.surface : colors.surfaceVariant,
        borderWidth: isSelected ? 1 : 0,
        borderColor: colors.outline,
        ...(radiusDir === "Right"
          ? {
              borderRightWidth: 1,
              borderRightColor: colors.outline,
            }
          : {}),
      },
    };
  };

  return (
    <>
      {label && (
        <Text
          className={`font-semibold uppercase`}
          style={{
            color: colors.onSurfaceVariant,
            fontSize: scale(12),
            fontFamily: "PlusJakartaSansSemiBold",
          }}
        >
          {label}
        </Text>
      )}

      <MainSegmentedButtons
        value={value}
        onValueChange={(newValue) => {
          onValueChange(newValue as T);
        }}
        buttons={buttons.map((button, index) => ({
          ...button,
          ...getStyle(button.value, index === 0 ? "Right" : "Left"),
        }))}
        style={[
          {
            backgroundColor: colors.surfaceVariant,
            height: scale(44),
            paddingVertical: 4,
            paddingHorizontal: 10,
            gap: 4,
            borderRadius: 50,
            justifyContent: "center",
            alignItems: "center",
          },
          containerStyle,
        ]}
      />
    </>
  );
};
