import { ReactElement } from "react";
import { View, ViewStyle } from "react-native";

export const ListRow = ({
  left,
  center,
  right,
  containerStyle,
}: {
  left?: ReactElement | React.ReactNode;
  center?: ReactElement | React.ReactNode;
  right?: ReactElement | React.ReactNode;
  containerStyle?: ViewStyle;
}) => {
  return (
    <View
      className="flex-row justify-center items-center"
      style={[containerStyle]}
    >
      {left && <View className={`flex-1}`}>{left}</View>}

      {center && <View className="flex-[4] items-start">{center}</View>}

      {right && <View className="flex-1 items-end">{right}</View>}
    </View>
  );
};
