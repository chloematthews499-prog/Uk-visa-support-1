/**
 * CSV download helper — works on web and native.
 * On web: triggers browser download via blob URL.
 * On native (iOS/Android): writes the file to cache, opens the OS share sheet
 *   so the user can save it to Files / Drive / email.
 */
import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

import { getToken } from "@/src/lib/api";

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL || "";

export async function downloadCsvExport(): Promise<{ ok: boolean; error?: string }> {
  const token = await getToken();
  if (!token) return { ok: false, error: "Not signed in" };

  try {
    const res = await fetch(`${BASE}/api/stats/export`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 402) return { ok: false, error: "Premium required" };
    if (!res.ok) return { ok: false, error: `Failed (${res.status})` };
    const text = await res.text();
    const filename = `uk-visas-travel-history-${new Date().toISOString().slice(0, 10)}.csv`;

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
      return { ok: true };
    }

    const fileUri = `${FileSystem.cacheDirectory}${filename}`;
    await FileSystem.writeAsStringAsync(fileUri, text, { encoding: FileSystem.EncodingType.UTF8 });
    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      await Sharing.shareAsync(fileUri, { mimeType: "text/csv", dialogTitle: "Save travel history CSV", UTI: "public.comma-separated-values-text" });
    }
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: e?.message || "Download failed" };
  }
}
