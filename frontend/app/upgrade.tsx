/**
 * Upgrade screen — Stripe premium subscription (monthly or yearly).
 */
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View, Platform } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import * as WebBrowser from "expo-web-browser";
import { Check, ChevronLeft, Sparkles, Star } from "lucide-react-native";

import { colors } from "@/src/lib/theme";
import { PrimaryButton } from "@/src/components/PrimaryButton";
import { api } from "@/src/lib/api";
import { useAuth } from "@/src/context/AuthContext";

const FEATURES: { icon: string; title: string; body: string }[] = [
  { icon: "👥", title: "Multiple visas & family", body: "Track visas for you, your partner, children — everyone in one account." },
  { icon: "🗓️", title: "Rolling absence tracker", body: "Automatic 12-month rolling calculations — spot ILR risks before they cost you." },
  { icon: "✈️", title: "Planned trip checker", body: "See the impact of a future trip on your allowance before you book." },
  { icon: "🎯", title: "ILR & citizenship milestones", body: "Countdown to indefinite leave and British citizenship for every profile." },
  { icon: "🔔", title: "Smart immigration alerts", body: "Visa expiry, renewal window and milestone reminders — never miss a date." },
  { icon: "📊", title: "Advanced dashboard", body: "One glance shows current visa, next milestone, absence status and next action." },
  { icon: "📄", title: "CSV travel exports", body: "Spreadsheet-friendly UK-formatted CSV of your entire travel history." },
  { icon: "🛡️", title: "Document organiser", body: "Store passports, BRPs and supporting evidence — organised by person and visa." },
  { icon: "🇬🇧", title: "Live gov.uk guidance", body: "Rules pulled straight from gov.uk for every visa type — always current." },
];

type Plan = "monthly" | "yearly";

const symbolFor = (c: string) => (c === "gbp" ? "£" : c === "usd" ? "$" : c === "eur" ? "€" : c.toUpperCase() + " ");

export default function Upgrade() {
  const router = useRouter();
  const { user, refresh } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<Plan>("yearly");
  const [pricing, setPricing] = useState<{
    monthly: { amount: number; currency: string };
    yearly: { amount: number; currency: string; savings_amount: number; savings_percent: number; equivalent_monthly: number };
  } | null>(null);

  useEffect(() => {
    api
      .config()
      .then((c) =>
        setPricing({
          monthly: { amount: c.plans.monthly.amount, currency: c.plans.monthly.currency },
          yearly: {
            amount: c.plans.yearly.amount,
            currency: c.plans.yearly.currency,
            savings_amount: c.plans.yearly.savings_amount,
            savings_percent: c.plans.yearly.savings_percent,
            equivalent_monthly: c.plans.yearly.equivalent_monthly,
          },
        }),
      )
      .catch(() => {});
  }, []);

  const onUpgrade = async () => {
    setError(null);
    setLoading(true);
    try {
      const { checkout_url, session_id } = await api.createCheckoutSession(selectedPlan);
      setSessionId(session_id);
      if (Platform.OS === "web") {
        window.location.href = checkout_url;
      } else {
        await WebBrowser.openBrowserAsync(checkout_url);
        await refresh();
        try {
          const status = await api.checkSessionStatus(session_id);
          if (status.is_premium) {
            await refresh();
            router.replace("/dashboard");
          }
        } catch {}
      }
    } catch (e: any) {
      setError(e?.message || "Failed to start checkout");
    } finally {
      setLoading(false);
    }
  };

  const monthlySym = pricing ? symbolFor(pricing.monthly.currency) : "£";
  const yearlySym = pricing ? symbolFor(pricing.yearly.currency) : "£";

  const ctaPrice = (() => {
    if (!pricing) return "";
    if (selectedPlan === "yearly") return `${yearlySym}${pricing.yearly.amount.toFixed(2)}/yr`;
    return `${monthlySym}${pricing.monthly.amount.toFixed(2)}/mo`;
  })();

  return (
    <LinearGradient colors={[colors.bgStart, colors.bgEnd]} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} testID="upgrade-back-button">
            <ChevronLeft size={22} color={colors.primaryText} />
          </Pressable>
          <Text style={styles.headerTitle}>Upgrade</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.heroCard}>
            <View style={styles.badgeRow}>
              <Sparkles size={20} color="#FFFFFF" />
              <Text style={styles.badgeText}>PREMIUM</Text>
            </View>
            <Text style={styles.heroTitle}>Take control of your immigration journey</Text>
            <Text style={styles.heroSubtitle}>
              Everything you need to keep track of your visas, travel, deadlines and important immigration milestones — all in one place.
            </Text>
          </View>

          <View style={styles.featuresBlock}>
            <Text style={styles.featuresHeading}>Premium includes</Text>
            {FEATURES.map((f) => (
              <View key={f.title} style={styles.featureRowV2}>
                <Text style={styles.featureIcon}>{f.icon}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.featureTitle}>{f.title}</Text>
                  <Text style={styles.featureBody}>{f.body}</Text>
                </View>
              </View>
            ))}
          </View>

          {pricing && !user?.is_premium && (
            <View style={styles.plansBlock}>
              <Text style={styles.plansHeading}>Choose your plan</Text>

              {/* Yearly card */}
              <Pressable
                onPress={() => setSelectedPlan("yearly")}
                style={[styles.planCard, selectedPlan === "yearly" && styles.planCardActive]}
                testID="plan-yearly"
              >
                <View style={styles.bestValueBadge}>
                  <Star size={11} color="#FFFFFF" fill="#FFFFFF" />
                  <Text style={styles.bestValueText}>BEST VALUE · SAVE {pricing.yearly.savings_percent}%</Text>
                </View>
                <View style={styles.planRow}>
                  <View style={[styles.radio, selectedPlan === "yearly" && styles.radioOn]}>
                    {selectedPlan === "yearly" && <View style={styles.radioDot} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.planName}>Yearly</Text>
                    <Text style={styles.planMonthly}>
                      Just {yearlySym}
                      {pricing.yearly.equivalent_monthly.toFixed(2)}/month, billed annually
                    </Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={styles.planPrice}>
                      {yearlySym}
                      {pricing.yearly.amount.toFixed(2)}
                    </Text>
                    <Text style={styles.planUnit}>per year</Text>
                  </View>
                </View>
                {pricing.yearly.savings_amount > 0 && (
                  <Text style={styles.savingsLine}>
                    Save {yearlySym}
                    {pricing.yearly.savings_amount.toFixed(2)} vs paying monthly
                  </Text>
                )}
              </Pressable>

              {/* Monthly card */}
              <Pressable
                onPress={() => setSelectedPlan("monthly")}
                style={[styles.planCard, selectedPlan === "monthly" && styles.planCardActive]}
                testID="plan-monthly"
              >
                <View style={styles.planRow}>
                  <View style={[styles.radio, selectedPlan === "monthly" && styles.radioOn]}>
                    {selectedPlan === "monthly" && <View style={styles.radioDot} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.planName}>Monthly</Text>
                    <Text style={styles.planMonthly}>Billed every month</Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={styles.planPrice}>
                      {monthlySym}
                      {pricing.monthly.amount.toFixed(2)}
                    </Text>
                    <Text style={styles.planUnit}>per month</Text>
                  </View>
                </View>
              </Pressable>
            </View>
          )}

          {error && <Text style={{ color: colors.dangerRed, textAlign: "center", marginTop: 12 }}>{error}</Text>}

          {user?.is_premium ? (
            <View style={{ marginTop: 16, alignItems: "center" }}>
              <Text style={{ color: colors.successGreenDark, fontWeight: "700", fontSize: 16 }}>
                You&apos;re already a Premium member
              </Text>
            </View>
          ) : (
            <View style={{ marginTop: 16 }}>
              <PrimaryButton
                title={`Subscribe for ${ctaPrice}`}
                onPress={onUpgrade}
                loading={loading}
                variant="indigo"
                testID="upgrade-subscribe-button"
              />
              {sessionId && (
                <Pressable
                  style={{ marginTop: 12, alignSelf: "center" }}
                  onPress={async () => {
                    try {
                      const s = await api.checkSessionStatus(sessionId);
                      if (s.is_premium) {
                        await refresh();
                        router.replace("/dashboard");
                      } else {
                        setError("Payment not completed yet. Please complete checkout.");
                      }
                    } catch (e: any) {
                      setError(e?.message);
                    }
                  }}
                  testID="upgrade-check-status-button"
                >
                  <Text style={{ color: colors.accentIndigo, fontWeight: "700" }}>
                    I&apos;ve completed payment — refresh
                  </Text>
                </Pressable>
              )}
            </View>
          )}
          <Text style={styles.footnote}>Secure checkout powered by Stripe. Cancel anytime.</Text>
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
  heroCard: {
    backgroundColor: colors.primaryCta,
    borderRadius: 28,
    padding: 24,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.accentIndigo,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    alignSelf: "flex-start",
  },
  badgeText: { color: "#FFFFFF", fontWeight: "800", letterSpacing: 1 },
  heroTitle: { color: "#FFFFFF", fontWeight: "900", fontSize: 26, marginTop: 18, letterSpacing: -0.6, lineHeight: 32 },
  heroSubtitle: { color: "#E0E7FF", fontSize: 14, marginTop: 12, lineHeight: 21 },
  featureRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  featuresBlock: { marginTop: 24, backgroundColor: colors.surface, borderRadius: 20, padding: 4 },
  featuresHeading: { fontSize: 18, fontWeight: "800", color: colors.primaryText, marginTop: 16, marginBottom: 12, marginLeft: 16 },
  featureRowV2: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  featureIcon: {
    fontSize: 22,
    width: 32,
    textAlign: "center",
  },
  featureTitle: { color: colors.primaryText, fontWeight: "800", fontSize: 14 },
  featureBody: { color: colors.mutedText, fontSize: 13, marginTop: 2, lineHeight: 18 },
  checkBox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.accentIndigo,
    alignItems: "center",
    justifyContent: "center",
  },
  featureText: { color: "#FFFFFF", fontSize: 15, fontWeight: "500", flex: 1 },
  plansBlock: { marginTop: 24, gap: 12 },
  plansHeading: { fontSize: 18, fontWeight: "800", color: colors.primaryText, marginBottom: 4 },
  planCard: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 2,
    borderColor: colors.borderLight,
    position: "relative",
  },
  planCardActive: {
    borderColor: colors.accentIndigo,
    backgroundColor: colors.accentIndigoSoft,
  },
  bestValueBadge: {
    position: "absolute",
    top: -10,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.successGreen,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  bestValueText: { color: "#FFFFFF", fontWeight: "900", fontSize: 10, letterSpacing: 0.5 },
  planRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.borderLight,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  radioOn: { borderColor: colors.accentIndigo },
  radioDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.accentIndigo },
  planName: { fontSize: 17, fontWeight: "800", color: colors.primaryText },
  planMonthly: { color: colors.mutedText, fontSize: 13, marginTop: 2 },
  planPrice: { fontSize: 22, fontWeight: "900", color: colors.primaryText, letterSpacing: -0.5 },
  planUnit: { color: colors.mutedText, fontSize: 11, marginTop: 2 },
  savingsLine: {
    marginTop: 10,
    color: colors.successGreenDark,
    fontWeight: "700",
    fontSize: 13,
    textAlign: "center",
  },
  footnote: { textAlign: "center", color: colors.mutedText, marginTop: 16, fontSize: 12 },
});
