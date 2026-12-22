import AsyncStorage from "@react-native-async-storage/async-storage";
import { Directory, File } from "expo-file-system";
import { Platform } from "react-native";

const DOWNLOAD_DIRECTORY_KEY = "equb-report-download-directory";
let sessionDirectory: Directory | null = null;

async function forgetDownloadDirectory() {
  sessionDirectory = null;
  if (Platform.OS === "android") {
    await AsyncStorage.removeItem(DOWNLOAD_DIRECTORY_KEY).catch(() => {});
  }
}

// Android's picker persists the URI grant across launches. iOS folder access
// lasts for the current session, so retain its Directory only in memory.
export async function prepareReportDownload(): Promise<Directory | null> {
  if (Platform.OS === "web") return null;
  try {
    if (!sessionDirectory && Platform.OS === "android") {
      const uri = await AsyncStorage.getItem(DOWNLOAD_DIRECTORY_KEY).catch(() => null);
      if (uri) sessionDirectory = new Directory(uri);
    }
    if (sessionDirectory) {
      // A saved URI alone does not guarantee access: it may have been revoked,
      // or the folder/provider may no longer exist.
      sessionDirectory.list();
      return sessionDirectory;
    }
  } catch {
    await forgetDownloadDirectory();
  }

  try {
    const directory = await Directory.pickDirectoryAsync();
    sessionDirectory = directory;
    if (Platform.OS === "android") {
      await AsyncStorage.setItem(DOWNLOAD_DIRECTORY_KEY, directory.uri).catch(() => {});
    }
    return directory;
  } catch (error) {
    const code = (error as { code?: string })?.code ?? "";
    const message = error instanceof Error ? error.message : String(error);
    if (/cancel/i.test(code) || /cancelled|canceled/i.test(message)) return null;
    throw error;
  }
}

export async function saveReportDownload(
  data: Uint8Array | string,
  filename: string,
  mimeType: string,
  directory: Directory,
) {
  try {
    // Use provider-returned names and URIs; concatenating content:// paths does
    // not reliably identify children of Android document-provider folders.
    const names = new Set(directory.list().map((file) => file.name));
    let uniqueName = filename;
    let suffix = 1;
    const dot = filename.lastIndexOf(".");
    while (names.has(uniqueName)) {
      uniqueName = `${filename.slice(0, dot)} (${suffix++})${filename.slice(dot)}`;
    }
    const destination = directory.createFile(uniqueName, mimeType);
    try {
      // PDF comes directly from Expo Print as base64; Excel is already bytes.
      // Avoid reopening temporary files across Expo Go filesystem scopes.
      if (typeof data === "string") {
        await destination.write(data, { encoding: "base64" });
      } else {
        await destination.write(data);
      }
      return destination;
    } catch (error) {
      try { destination.delete(); } catch { /* Preserve the original write error. */ }
      throw error;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/permission|access|denied|not found|does not exist/i.test(message)) {
      await forgetDownloadDirectory();
    }
    throw error;
  }
}

export async function openReportDownload(uri: string, mimeType: string) {
  try {
    await new File(uri).preview({ mimeType });
    return true;
  } catch {
    return false;
  }
}
