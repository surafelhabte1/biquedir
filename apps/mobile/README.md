# Expo/React Native mobile application with offline-first SQLite store, durable sync queue and independent EDIR/EQUB feature areas.

## Release size

Install dependencies from the repository root using the workspace `pnpm-lock.yaml`.
Keep only that workspace lockfile: a root `package-lock.json` makes EAS select npm
instead of pnpm, which leaves the mobile workspace dependencies uninstalled.
Run local production APK builds from `apps/mobile` with
`pnpm dlx eas-cli build --platform android --profile production-apk --local`.
Android production builds use App Bundles (`eas.json`) and enable R8 minification
and resource shrinking through `expo-build-properties` (`app.json`). These settings
require a new native release build; a JavaScript update does not apply them. For
local builds with an existing generated `android/` directory, run Expo prebuild
to synchronize the configuration before building a release.

Compare Play Console's per-device download sizes between production builds, rather
than comparing a universal APK or development build with an App Bundle. Smoke-test
authentication, navigation, notifications, file import/export, image uploads, and
the draw animation on the release build after changing native dependencies or
shrinking settings.

Keep indirect runtime dependencies: Skia supports the confetti animation,
`react-native-pager-view` supports Paper tabs, and `expo-network` and
`expo-web-browser` support Better Auth. The unused regular and medium Geist Mono
fonts are omitted; the bold font remains for the screens that use it.

## Push notifications

The app reads the EAS project ID from `extra.eas.projectId` in `app.json`; `EXPO_PUBLIC_EAS_PROJECT_ID` is a fallback. Push registration requires an iOS or Android device, notification permission, and valid APNs/FCM credentials configured for the EAS project.

For Android, replace the placeholder `android.package` in `app.json` with the final application ID, then register an app in Firebase using that exact ID. Download its `google-services.json` and place it at `apps/mobile/google-services.json`, which is the path configured by `android.googleServicesFile`. Separately, upload the Firebase service-account private key to EAS as the Android FCM V1 credential. These are different JSON files; never commit the service-account private key.

Use a development or production build after changing native Firebase configuration. Expo Go does not support Android remote push notifications.

Android push notifications use the white BIQUEDIR mark from `assets/images/notification-icon.png` as the system tray icon. Rebuild the native app after changing this icon.

The bell in an EDIR or EQUB Overview header opens that organization's notification center. A root-level watcher refreshes the unread count when a foreground push arrives, when the app returns to the foreground, and every five seconds while active. It only requests the unread count; the full list refreshes when its screen is focused, every 30 seconds while open, or immediately after a relevant push. Tapping a push notification opens its notification details and marks it as read.

The database signals the API after an in-app notification transaction commits, so push dispatch starts immediately; a five-second sweep remains as recovery if the listener is unavailable. Expo, APNs/FCM, device connectivity, and OS scheduling affect actual delivery time, so delivery within five seconds cannot be guaranteed. Visible remote notifications are handled by the OS while the app is backgrounded or closed; background JavaScript execution is platform-dependent.
