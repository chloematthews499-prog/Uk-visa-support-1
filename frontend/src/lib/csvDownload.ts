/**
 * CSV download helper — works on web and native.
 *
 * Behaviour:
 *   • Web       : blob URL download (browser handles the save location).
 *   • iOS       : file is written to app cache, then the OS share sheet opens so
 *                 the user can tap "Save to Files" (Files app / iCloud Drive) or
 *                 mail it to themselves.
 *   • Android   : uses the Storage Access Framework so the user picks a visible
 *                 folder (e.g. Downloads) and the file is written there — after
 *                 which the file is trivially findable via the Files app.
 *                 Falls back to the share sheet if the user cancels the picker.
 */
import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

import { getToken } from "@/src/lib/api";

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL || "";

export type CsvDownloadResult = {
  ok: boolean;
  method?: "web" | "saved" | "shared";
  location?: string;   // Human-readable hint (e.g. "Downloads")
  error?: string;
};

export async function downloadCsvExport(): Promise<CsvDownloadResult> {
  const token = await getToken();
  if (!token) return { ok: false, error: "Not signed in" };

  try {
    const res = await fetch(`${BASE}/api/stats/export`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 402) return { ok: false, error: "Premium required" };
    if (!res.ok) return { ok: false, error: `Failed (${res.status})` };
    const text = await res.text();
    const dateStr = new Date().toISOString().slice(0, 10);
    const filename = `uk-visas-travel-history-${dateStr}.csv`;

    // Web: use anchor + blob URL — browser prompts for save location.
    if (Platform.OS === "web") {
      const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      return { ok: true, method: "web" };
    }

    // Android: use Storage Access Framework so the file lands in a place the
    // user can find (Downloads, or any folder they pick).
    if (Platform.OS === "android" && FileSystem.StorageAccessFramework) {
      try {
        const saf = FileSystem.StorageAccessFramework;
        const perm = await saf.requestDirectoryPermissionsAsync();
        if (perm.granted && perm.directoryUri) {
          const fileUri = await saf.createFileAsync(perm.directoryUri, filename, "text/csv");
          await saf.writeAsStringAsync(fileUri, text, { encoding: FileSystem.EncodingType.UTF8 });
          return { ok: true, method: "saved", location: prettyLocationFromUri(perm.directoryUri) };
        }
        // User cancelled the folder picker — fall through to share sheet.
      } catch {
        // Fall through to share sheet on SAF errors (e.g. Expo Go limitations).
      }
    }

    // iOS + Android fallback: write to cache and open the OS share sheet.
    const fileUri = `${FileSystem.cacheDirectory}${filename}`;
    await FileSystem.writeAsStringAsync(fileUri, text, { encoding: FileSystem.EncodingType.UTF8 });
    const canShare = await Sharing.isAvailableAsync();
    if (!canShare) {
      return {
        ok: true,
        method: "saved",
        location: "app cache (sharing unavailable on this build)",
      };
    }
    await Sharing.shareAsync(fileUri, {
      mimeType: "text/csv",
      dialogTitle: "Save travel history CSV",
      UTI: "public.comma-separated-values-text",
    });
    return { ok: true, method: "shared" };
  } catch (e: any) {
    return { ok: false, error: e?.message || "Download failed" };
  }
}

function prettyLocationFromUri(uri: string): string {
  // SAF URIs look like content://com.android.providers.downloads.documents/tree/...
  const decoded = decodeURIComponent(uri);
  if (/downloads/i.test(decoded)) return "Downloads";
  if (/documents/i.test(decoded)) return "Documents";
  if (/drive/i.test(decoded)) return "Google Drive";
  return "chosen folder";
}
