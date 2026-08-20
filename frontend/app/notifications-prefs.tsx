/**
 * Notification & reminder preferences. Wires to the backend /preferences endpoint.
 */
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChevronLeft, Bell, Clock } from "lucide-react-native";

import { colors } from "@/src/lib/theme";
import { Card } from "@/src/components/UI";
import { api } from "@/src/lib/api";

const REMINDER_OPTIONS: { value: number; label: string }[] = [
  { value: 30, label: "30 days" },
  { value: 60, label: "60 days" },
  { value: 90, label: "90 days" },
  { value: 180, label: "6 months" },
];

export default function NotificationsPrefs() {
  const router = useRouter();
  const [reminderDays, setReminderDays] = useState<number[]>([30, 60, 90]);
  const [expiryAlerts, setExpiryAlerts] = useState(true);
  const [ilrAlerts, setIlrAlerts] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const p = await api.getPreferences();
        setReminderDays(p.reminder_days_advance || [30, 60, 90]);
        setExpiryAlerts(p.push_expiry_alerts);
        setIlrAlerts(p.push_ilr_alerts);
      } catch (e) {
        console.warn("failed to load preferences", e);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const toggleDay = async (value: number) => {
    const next = reminderDays.includes(value)
      ? reminderDays.filter((d) => d !== value)
      : [...reminderDays, value].sort((a, b) => b - a);
    const safeNext = next.length ? next : [30]; // never allow empty
    setReminderDays(safeNext);
    persist({ reminder_days_advance: safeNext });
  };

  const persist = async (
    updates: { reminder_days_advance?: number[]; push_expiry_alerts?: boolean; push_ilr_alerts?: boolean },
  ) => {
    setSaving(true);
    setSaveMsg(null);
    try {
      await api.updatePreferences(updates);
      setSaveMsg("Saved ✓");
      setTimeout(() => setSaveMsg(null), 2500);
    } catch (e: any) {
      setSaveMsg(e?.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <LinearGradient colors={[colors.bgStart, colors.bgEnd]} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} testID="prefs-back-button">
            <ChevronLeft size={22} color={colors.primaryText} />
          </Pressable>
          <Text style={styles.headerTitle}>Notifications</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView contentContainerStyle={styles.scroll}>
          {loading ? (
            <ActivityIndicator color={colors.accentIndigo} />
          ) : (
            <>
              <Card testID="prefs-reminder-timing-card">
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 8 }}>
                  <View style={styles.iconBadge}>
                    <Clock size={20} color={colors.accentIndigo} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>Reminder timing</Text>
                    <Text style={styles.cardSubtitle}>
                      When should we warn you before an important immigration date?
                    </Text>
                  </View>
                </View>
                <View style={styles.chipRow}>
                  {REMINDER_OPTIONS.map((o) => {
                    const selected = reminderDays.includes(o.value);
                    return (
                      <Pressable
                        key={o.value}
                        onPress={() => toggleDay(o.value)}
                        style={[styles.dayChip, selected && styles.dayChipActive]}
                        testID={`prefs-reminder-${o.value}`}
                      >
                        <Text style={selected ? styles.dayChipTextActive : styles.dayChipText}>{o.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={styles.helper}>
                  Applies to visa expiry, ILR eligibility and citizenship milestones. Multiple values can be selected.
                </Text>
              </Card>

              <View style={{ height: 16 }} />
              <Card testID="prefs-push-card">
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 }}>
                  <View style={styles.iconBadge}>
                    <Bell size={20} color={colors.accentIndigo} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>Push categories</Text>
                    <Text style={styles.cardSubtitle}>Choose which reminders arrive as push notifications.</Text>
                  </View>
                </View>
                <ToggleRow
                  label="Visa expiry reminders"
                  value={expiryAlerts}
                  onChange={(v) => {
                    setExpiryAlerts(v);
                    persist({ push_expiry_alerts: v });
                  }}
                  testID="pref-visa-expiry"
                />
                <ToggleRow
                  label="ILR & citizenship milestones"
                  value={ilrAlerts}
                  onChange={(v) => {
                    setIlrAlerts(v);
                    persist({ push_ilr_alerts: v });
                  }}
                  testID="pref-ilr"
                />
              </Card>

              {saveMsg && (
                <Text
                  style={[styles.savedMsg, saveMsg.includes("✓") ? { color: colors.successGreenDark } : { color: colors.dangerRed }]}
                  testID="prefs-save-status"
                >
                  {saveMsg}
                </Text>
              )}
              {saving && <ActivityIndicator style={{ marginTop: 8 }} color={colors.accentIndigo} />}

              <Text style={styles.footnote}>
                Push notifications require the app to be installed via a real device build. In Expo Go and the web preview, alerts still appear inside the app.
              </Text>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

function ToggleRow({ label, value, onChange, testID }: { label: string; value: boolean; onChange: (v: boolean) => void; testID?: string }) {
  return (
    <View style={styles.row}>
      <Text style={{ color: colors.primaryText, fontWeight: "600", flex: 1 }}>{label}</Text>
      <Switch value={value} onValueChange={onChange} testID={testID} />
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 24, paddingTop: 8, paddingBottom: 8 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 18, fontWeight: "800", color: colors.primaryText },
  scroll: { padding: 24, paddingBottom: 48 },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 12 },
  iconBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.accentIndigoSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: { fontWeight: "800", color: colors.primaryText, fontSize: 16 },
  cardSubtitle: { color: colors.mutedText, marginTop: 2, fontSize: 12, lineHeight: 17 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  dayChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  dayChipActive: {
    backgroundColor: colors.accentIndigo,
    borderColor: colors.accentIndigo,
  },
  dayChipText: { color: colors.primaryText, fontWeight: "600", fontSize: 13 },
  dayChipTextActive: { color: "#FFFFFF", fontWeight: "700", fontSize: 13 },
  helper: { color: colors.mutedText, fontSize: 12, marginTop: 12, lineHeight: 17 },
  savedMsg: { textAlign: "center", marginTop: 12, fontWeight: "600" },
  footnote: { textAlign: "center", marginTop: 20, color: colors.mutedText, fontSize: 12, lineHeight: 17, paddingHorizontal: 8 },
});
