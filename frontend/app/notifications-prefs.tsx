/**
 * Notification preferences placeholder.
 */
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChevronLeft, Bell } from "lucide-react-native";
import { useState } from "react";

import { colors } from "@/src/lib/theme";
import { Card } from "@/src/components/UI";

export default function NotificationsPrefs() {
  const router = useRouter();
  const [visaExpiry, setVisaExpiry] = useState(true);
  const [ilrMilestones, setIlrMilestones] = useState(true);
  const [travelReminders, setTravelReminders] = useState(true);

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
          <Card>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 }}>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.accentIndigoSoft, alignItems: "center", justifyContent: "center" }}>
                <Bell size={20} color={colors.accentIndigo} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "800", color: colors.primaryText, fontSize: 16 }}>Push Notifications</Text>
                <Text style={{ color: colors.mutedText, marginTop: 2 }}>Choose which reminders matter to you</Text>
              </View>
            </View>
            <ToggleRow label="Visa expiry reminders" value={visaExpiry} onChange={setVisaExpiry} testID="pref-visa-expiry" />
            <ToggleRow label="ILR & citizenship milestones" value={ilrMilestones} onChange={setIlrMilestones} testID="pref-ilr" />
            <ToggleRow label="Travel & absence reminders" value={travelReminders} onChange={setTravelReminders} testID="pref-travel" />
          </Card>
          <Text style={{ textAlign: "center", marginTop: 16, color: colors.mutedText, fontSize: 12 }}>
            Notifications require the app to be installed via your published build (iOS / Android). Preview builds may not receive pushes.
          </Text>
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
});
