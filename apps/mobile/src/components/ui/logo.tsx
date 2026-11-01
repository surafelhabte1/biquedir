import { View, ViewStyle } from "react-native";
import { Avatar, useTheme } from "react-native-paper";
const logo = require("@/assets/images/logo.png");

export const Index = ({ style }: { style: ViewStyle }) => {

  return (
    <View className="items-center mb-4">
      <Avatar.Image size={150} source={logo} style={style} />
    </View>
  );
};
