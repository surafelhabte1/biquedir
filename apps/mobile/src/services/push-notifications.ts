import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { apiRequest } from "@/src/services/api";

const PUSH_TOKEN_STORAGE_KEY = "biquedir_expo_push_token";
const PUSH_TOKEN_UNREGISTER_TIMEOUT_MS = 5_000;

export async function registerDevicePushToken(): Promise<void> {
  if (Platform.OS !== "ios" && Platform.OS !== "android") {
    return;
  }

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId ??
    process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
  if (!projectId) {
    throw new Error(
      "Expo push notifications require an EAS project ID in the app configuration.",
    );
  }

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "BIQUEDIR updates",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
    });
  }

  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") {
    ({ status } = await Notifications.requestPermissionsAsync());
  }
  if (status !== "granted") {
    await unregisterDevicePushToken();
    return;
  }

  const { data: token } = await Notifications.getExpoPushTokenAsync({
    projectId,
  });
  await apiRequest("/api/notifications/push-token", {
    method: "POST",
    data: { token, platform: Platform.OS },
  });
  await AsyncStorage.setItem(PUSH_TOKEN_STORAGE_KEY, token);
}

export async function unregisterDevicePushToken(): Promise<void> {
  const token = await AsyncStorage.getItem(PUSH_TOKEN_STORAGE_KEY);
  if (!token) return;

  await apiRequest("/api/notifications/push-token", {
    method: "DELETE",
    data: { token },
    timeout: PUSH_TOKEN_UNREGISTER_TIMEOUT_MS,
    suppressGlobalErrorToast: true,
  });
  await AsyncStorage.removeItem(PUSH_TOKEN_STORAGE_KEY);
  await Notifications.dismissAllNotificationsAsync();
}
