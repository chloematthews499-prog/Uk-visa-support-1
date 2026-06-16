/**
 * Register the device with the backend's push relay.
 * Native only — web is a no-op. Failures are swallowed (non-blocking).
 */
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import { api } from "@/src/lib/api";

export async function registerForPush(): Promise<void> {
  if (Platform.OS === "web") return;
  if (!Device.isDevice) return;

  try {
    const existing = await Notifications.getPermissionsAsync();
    let status = existing.status;
    if (status !== "granted" && existing.canAskAgain !== false) {
      const req = await Notifications.requestPermissionsAsync();
      status = req.status;
    }
    if (status !== "granted") return;

    const tokenResp = await Notifications.getDevicePushTokenAsync();
    await api.registerPush(Platform.OS, tokenResp.data as string);
  } catch (e) {
    // eslint-disable-next-line no-console
    console.warn("Push registration failed:", e);
  }
}
