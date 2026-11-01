import { LucideIcon } from "lucide-react-native";
import { StyleProp, ViewStyle } from "react-native";
import { Avatar } from "react-native-paper";
import { scale } from "react-native-size-matters";

export const initials = (name: string) =>
  name
    .split(" ")
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

type Props = {
  title?: string;
  image?: any;
  icon?: LucideIcon;
  iconColor?: string;

  vertical?: boolean;
  type?: "TEXT" | "IMAGE" | "ICON";
  size?: number;
  containerStyle?: StyleProp<ViewStyle>;
};

export const Index = ({
  title,
  image,
  icon: Icon,
  vertical = true,
  type = "IMAGE",
  size = 40,
  containerStyle,
  iconColor,
}: Props) => {
  const avatarSize = scale(size);

  if (type === "IMAGE") {
    return (
      <Avatar.Image
        size={avatarSize}
        source={image || require("@/assets/images/default-placeholder.png")}
        style={[
          {
            borderRadius: 16,
            marginRight: 10,
          },
          containerStyle,
        ]}
      />
    );
  }

  if (type === "TEXT") {
    return (
      <Avatar.Text
        size={avatarSize}
        label={title ? initials(title) : ""}
        color="#FFFFFF"
        style={[
          {
            borderRadius: 16,
            marginRight: 10,
          },
          containerStyle,
        ]}
      />
    );
  }

  if (type === "ICON" && Icon) {
    return (
      <Avatar.Icon
        size={avatarSize}
        color={iconColor}
        icon={() => <Icon size={scale(20)} color={iconColor} />}
        style={[
          {
            borderRadius: 16,
            marginRight: 10,
          },
          containerStyle,
        ]}
      />
    );
  }

  return null;
};
