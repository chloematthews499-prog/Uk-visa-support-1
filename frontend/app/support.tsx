/**
 * Support / contact page.
 */
import { Pressable, ScrollView, StyleSheet, Text, View, Linking } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChevronLeft, Mail } from "lucide-react-native";

import { colors } from "@/src/lib/theme";
import { Card } from "@/src/components/UI";

export default function Support() {
  const router = useRouter();
  return (
    <LinearGradient colors={[colors.bgStart, colors.bgEnd]} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <ChevronLeft size={22} color={colors.primaryText} />
          </Pressable>
          <Text style={styles.headerTitle}>Support</Text>
          <View style={{ width: 40 }} />
        </View>
        <ScrollView contentContainerStyle={styles.scroll}>
          <Card>
            <View style={{ alignItems: "center", paddingVertical: 16 }}>
              <Mail size={32} color={colors.accentIndigo} />
              <Text style={{ fontSize: 18, fontWeight: "800", color: colors.primaryText, marginTop: 12 }}>We&apos;re here to help</Text>
              <Text style={{ color: colors.mutedText, textAlign: "center", marginTop: 8 }}>
                For questions about your account, billing, or features, get in touch with our team.
              </Text>
              <Pressable
                onPress={() => Linking.openURL("mailto:ukvisasupport1@gmail.com")}
                style={styles.cta}
                testID="contact-email-button"
              >
                <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>Email ukvisasupport1@gmail.com</Text>
              </Pressable>
            </View>
          </Card>
          <Text style={{ textAlign: "center", color: colors.mutedText, fontSize: 12, marginTop: 16, lineHeight: 18 }}>
            UK Visas Checklist is a tracking tool. For legal immigration advice, please consult an OISC-registered immigration advisor.
          </Text>
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 24, paddingTop: 8, paddingBottom: 8 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 18, fontWeight: "800", color: colors.primaryText },
  scroll: { padding: 24, paddingBottom: 48 },
  cta: {
    backgroundColor: colors.primaryCta,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 14,
    marginTop: 16,
  },
});
