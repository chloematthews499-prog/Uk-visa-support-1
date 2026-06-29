/**
 * Landing screen — first thing users see when logged out.
 */
import { StyleSheet, Text, View, TouchableOpacity, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import { ArrowRight, Shield, Globe2, Bell, Clock } from "lucide-react-native";

import { colors } from "@/src/lib/theme";

export default function Landing() {
  const router = useRouter();

  return (
    <LinearGradient colors={[colors.bgStart, colors.bgEnd]} style={styles.gradient}>
      <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
        <View style={styles.header}>
          <Text style={styles.brand} testID="landing-brand">
            UK Visas Checklist
          </Text>
          <Pressable
            onPress={() => router.push("/login")}
            style={({ pressed }) => [styles.signInPill, { opacity: pressed ? 0.7 : 1 }]}
            testID="landing-sign-in-button"
          >
            <Text style={styles.signInText}>Sign In</Text>
          </Pressable>
        </View>

        <View style={styles.heroBlock}>
          <Text style={styles.heading} testID="landing-heading">
            Track your UK{"\n"}immigration{"\n"}timeline with{"\n"}confidence
          </Text>
          <Text style={styles.subheading}>
            Visa reminders, UK absence tracking, and residency timelines in one secure app
          </Text>
        </View>

        <View style={styles.featureRow}>
          <FeatureBadge icon={<Shield size={18} color={colors.accentIndigo} strokeWidth={2.4} />} label="ILR Tracking" />
          <FeatureBadge icon={<Globe2 size={18} color={colors.accentIndigo} strokeWidth={2.4} />} label="Absences" />
          <FeatureBadge icon={<Bell size={18} color={colors.accentIndigo} strokeWidth={2.4} />} label="Reminders" />
          <FeatureBadge icon={<Clock size={18} color={colors.accentIndigo} strokeWidth={2.4} />} label="Timeline" />
        </View>

        <TouchableOpacity
          activeOpacity={0.85}
          style={styles.cta}
          onPress={() => router.push("/register")}
          testID="landing-get-started-button"
        >
          <Text style={styles.ctaText}>Get Started</Text>
          <ArrowRight size={22} color="#FFFFFF" strokeWidth={2.4} />
        </TouchableOpacity>
        <Pressable onPress={() => router.push("/privacy")} testID="landing-privacy-link">
          <Text style={styles.footnote}>
            By continuing you agree to our{" "}
            <Text style={styles.footnoteLink} onPress={() => router.push("/terms")}>Terms</Text>{" "}&{" "}
            <Text style={styles.footnoteLink}>Privacy Policy</Text>
          </Text>
        </Pressable>
        <Text style={styles.footnote}>Not affiliated with UK Visas and Immigration</Text>
      </SafeAreaView>
    </LinearGradient>
  );
}

function FeatureBadge({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <View style={styles.badge}>
      {icon}
      <Text style={styles.badgeText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  gradient: { flex: 1 },
  container: { flex: 1, paddingHorizontal: 24, paddingBottom: 24 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 8,
  },
  brand: {
    color: colors.accentIndigo,
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  signInPill: {
    backgroundColor: colors.surface,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  signInText: { color: colors.primaryText, fontWeight: "600", fontSize: 14 },
  heroBlock: {
    flex: 1,
    justifyContent: "center",
  },
  heading: {
    color: colors.primaryText,
    fontSize: 44,
    fontWeight: "900",
    letterSpacing: -1.5,
    lineHeight: 50,
  },
  subheading: {
    marginTop: 16,
    color: colors.mutedText,
    fontSize: 16,
    lineHeight: 24,
    maxWidth: 320,
  },
  featureRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 24,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255,255,255,0.85)",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  badgeText: {
    color: colors.primaryText,
    fontWeight: "600",
    fontSize: 13,
  },
  cta: {
    backgroundColor: colors.primaryCta,
    borderRadius: 18,
    paddingVertical: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  ctaText: { color: "#FFFFFF", fontWeight: "700", fontSize: 17 },
  footnote: {
    textAlign: "center",
    color: colors.mutedText,
    fontSize: 12,
    marginTop: 12,
  },
  footnoteLink: {
    color: colors.accentIndigo,
    fontWeight: "700",
  },
});
