/**
 * Settings screen.
 */
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import { Bell, ChevronLeft, ChevronRight, CreditCard, FileText, LogOut, Mail, Shield, Sparkles, User } from "lucide-react-native";

import { useAuth } from "@/src/context/AuthContext";
import { colors } from "@/src/lib/theme";
import { Card } from "@/src/components/UI";

export default function Settings() {
  const router = useRouter();
  const { user, signOut } = useAuth();

  return (
    <LinearGradient colors={[colors.bgStart, colors.bgEnd]} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} testID="settings-back-button">
            <ChevronLeft size={22} color={colors.primaryText} />
          </Pressable>
          <Text style={styles.headerTitle}>Settings</Text>
          <View style={{ width: 40 }} />
        </View>
        <ScrollView contentContainerStyle={styles.scroll}>
          <Card testID="account-card">
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 }}>
              <View style={styles.avatar}>
                <User size={22} color={colors.accentIndigo} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "800", color: colors.primaryText, fontSize: 16 }}>{user?.name || "Member"}</Text>
                <Text style={{ color: colors.mutedText, marginTop: 2 }}>{user?.email}</Text>
              </View>
              {user?.is_premium && (
                <View style={styles.premiumPill}>
                  <Sparkles size={12} color="#FFFFFF" />
                  <Text style={{ color: "#FFFFFF", fontWeight: "800", fontSize: 11, marginLeft: 4 }}>PREMIUM</Text>
                </View>
              )}
            </View>
          </Card>

          <View style={{ height: 16 }} />
          <Card>
            <Row icon={<Sparkles size={20} color={colors.accentIndigo} />} label={user?.is_premium ? "Manage subscription" : "Upgrade to Premium"} onPress={() => router.push("/upgrade")} testID="settings-upgrade-row" />
            <Divider />
            <Row icon={<Bell size={20} color={colors.accentIndigo} />} label="Notification preferences" onPress={() => router.push("/notifications-prefs")} testID="settings-notifications-row" />
            <Divider />
            <Row icon={<Mail size={20} color={colors.accentIndigo} />} label="Contact support" onPress={() => router.push("/support")} testID="settings-support-row" />
            <Divider />
            <Row icon={<Shield size={20} color={colors.accentIndigo} />} label="Privacy policy" onPress={() => router.push("/privacy")} testID="settings-privacy-row" />
            <Divider />
            <Row icon={<FileText size={20} color={colors.accentIndigo} />} label="Terms of service" onPress={() => router.push("/terms")} testID="settings-terms-row" />
            <Divider />
            <Row
              icon={<LogOut size={20} color={colors.dangerRed} />}
              label="Sign out"
              danger
              onPress={async () => {
                await signOut();
                router.replace("/landing");
              }}
              testID="settings-signout-row"
            />
          </Card>

          <Text style={styles.footnote}>UK Visas Checklist helps track your visa timeline. Not legal advice. Always consult an immigration advisor for important decisions.</Text>
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

function Row({ icon, label, onPress, danger, testID }: { icon: React.ReactNode; label: string; onPress: () => void; danger?: boolean; testID?: string }) {
  return (
    <Pressable onPress={onPress} style={styles.row} testID={testID}>
      {icon}
      <Text style={{ flex: 1, color: danger ? colors.dangerRed : colors.primaryText, fontWeight: "600", fontSize: 15 }}>{label}</Text>
      <ChevronRight size={18} color={colors.mutedText} />
    </Pressable>
  );
}
function Divider() {
  return <View style={{ height: 1, backgroundColor: colors.borderLight, marginVertical: 4 }} />;
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 24, paddingTop: 8, paddingBottom: 8 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 18, fontWeight: "800", color: colors.primaryText },
  scroll: { padding: 24, paddingBottom: 48 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accentIndigoSoft, alignItems: "center", justifyContent: "center" },
  premiumPill: { flexDirection: "row", alignItems: "center", backgroundColor: colors.accentIndigo, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14 },
  footnote: { textAlign: "center", color: colors.mutedText, fontSize: 12, marginTop: 24, lineHeight: 18 },
});
