import { Text } from "@/src/components/ui/text";
import { View } from "react-native";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { signOut } from "@/lib/auth/auth-client";
import { router } from "expo-router";

export default function Index() {
  return (
    <View className="flex-1 items-center justify-center bg-background">
      <Text>Welcome to the Home Screen</Text>
      <TouchableOpacity
        onPress={() => {
          // Navigate to the login screen
          signOut().then(() => {
            // After signing out, navigate to the login screen
            router.push("/(auth)/login");
          });
        }}
        className="mt-4 px-4 py-2 bg-primary rounded"
      >
        <Text className="text-blue-500">Sign Out</Text>
      </TouchableOpacity>
    </View>
  );
}
