import { useUserStore } from "@/src/store/auth.store";
import { useTenantStore } from "@/src/store/tenant.store";
import { Redirect } from "expo-router";

export default function Index() {
  const { userData } = useUserStore((state) => state);
  const isUserHydrated = useUserStore((state) => state.isHydrated);
  const skipOnBoarding = useTenantStore((state) => state.skipOnBoarding);
  const isTenantHydrated = useTenantStore((state) => state.isHydrated);

  if (!isUserHydrated || !isTenantHydrated) {
    return null;
  }

  if (!userData?.token && !skipOnBoarding) {
    return <Redirect href="/(onBoarding)" />;
  }

  if (!userData?.token) {
    return <Redirect href="/(auth)/login" />;
  }

  return <Redirect href="/contexts" />;
}
