import { Stack } from "expo-router";

export default function EdirLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, animation: "none" }}>
      <Stack.Screen
        name="contributions/select-penalty-members"
        options={{ animation: "slide_from_bottom" }}
      />
    </Stack>
  );
}
