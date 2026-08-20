/**
 * PDF Immigration Report download helper — cross-platform.
 * Uses Android SAF where available; iOS/native fallback via Share sheet.
 */
import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

import { getToken } from "@/src/lib/api";

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL || "";

export type PdfDownloadResult = {
  ok: boolean;
  method?: "web" | "saved" | "shared";
  location?: string;
  error?: string;
};

export async function downloadPdfReport(): Promise<PdfDownloadResult> {
  const token = await getToken();
  if (!token) return { ok: false, error: "Not signed in" };

  const dateStr = new Date().toISOString().slice(0, 10);
  const filename = `uk-visas-immigration-report-${dateStr}.pdf`;

  try {
    const res = await fetch(`${BASE}/api/stats/report.pdf`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 402) return { ok: false, error: "Premium required" };
    if (!res.ok) return { ok: false, error: `Failed (${res.status})` };

    // Web: use blob URL for direct download.
    if (Platform.OS === "web") {
      const blob = await res.blob();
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

    // Native: fetch as binary, base64-encode into a cache file.
    const arrayBuf = await res.arrayBuffer();
    const b64 = arrayBufferToBase64(arrayBuf);

    if (Platform.OS === "android" && FileSystem.StorageAccessFramework) {
      try {
        const saf = FileSystem.StorageAccessFramework;
        const perm = await saf.requestDirectoryPermissionsAsync();
        if (perm.granted && perm.directoryUri) {
          const fileUri = await saf.createFileAsync(perm.directoryUri, filename, "application/pdf");
          await saf.writeAsStringAsync(fileUri, b64, { encoding: FileSystem.EncodingType.Base64 });
          return { ok: true, method: "saved", location: prettyLocationFromUri(perm.directoryUri) };
        }
      } catch {
        // fall through to share sheet
      }
    }

    const fileUri = `${FileSystem.cacheDirectory}${filename}`;
    await FileSystem.writeAsStringAsync(fileUri, b64, { encoding: FileSystem.EncodingType.Base64 });
    const canShare = await Sharing.isAvailableAsync();
    if (!canShare) return { ok: true, method: "saved", location: "app cache" };
    await Sharing.shareAsync(fileUri, {
      mimeType: "application/pdf",
      dialogTitle: "Save your immigration report",
      UTI: "com.adobe.pdf",
    });
    return { ok: true, method: "shared" };
  } catch (e: any) {
    return { ok: false, error: e?.message || "Download failed" };
  }
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)));
  }
  // @ts-ignore btoa exists on RN + web
  return typeof btoa === "function" ? btoa(binary) : Buffer.from(binary, "binary").toString("base64");
}

function prettyLocationFromUri(uri: string): string {
  const decoded = decodeURIComponent(uri);
  if (/downloads/i.test(decoded)) return "Downloads";
  if (/documents/i.test(decoded)) return "Documents";
  if (/drive/i.test(decoded)) return "Google Drive";
  return "chosen folder";
}
