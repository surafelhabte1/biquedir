import { LucideIcon, UserRound } from "lucide-react-native";
import type { ImageSourcePropType, StyleProp, ViewStyle } from "react-native";
import { Avatar, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { authClient } from "@/lib/auth/auth-client";

let sessionCookieRequest: Promise<string | null | undefined> | undefined;

export function getSessionCookie() {
  sessionCookieRequest ??= Promise.resolve()
    .then(() => authClient.getCookie())
    .finally(() => {
      sessionCookieRequest = undefined;
    });
  return sessionCookieRequest;
}

export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

type Props = {
  title?: string;
  image?: ImageSourcePropType;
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
  const { colors } = useTheme();

  if (type === "IMAGE") {
    if (!image) {
      if (title?.trim()) {
        return (
          <Avatar.Text
            size={avatarSize}
            label={initials(title)}
            color={colors.onPrimary}
            style={[
              {
                borderRadius: 16,
                marginRight: 10,
                backgroundColor: colors.primary,
              },
              containerStyle,
            ]}
          />
        );
      }
      return (
        <Avatar.Icon
          size={avatarSize}
          color={colors.onSecondaryContainer}
          icon={() => (
            <UserRound size={scale(20)} color={colors.onSecondaryContainer} />
          )}
          style={[
            {
              borderRadius: 16,
              marginRight: 10,
              backgroundColor: colors.secondaryContainer,
            },
            containerStyle,
          ]}
        />
      );
    }

    return (
      <Avatar.Image
        size={avatarSize}
        source={image}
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
        color={colors.onPrimary}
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
