/**
 * Upgrade screen — Stripe premium subscription.
 */
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View, Platform, Linking } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import * as WebBrowser from "expo-web-browser";
import { ChevronLeft, Check, Sparkles } from "lucide-react-native";

import { colors } from "@/src/lib/theme";
import { PrimaryButton } from "@/src/components/PrimaryButton";
import { api } from "@/src/lib/api";
import { useAuth } from "@/src/context/AuthContext";

const FEATURES = [
  "Detailed year-by-year absence analytics",
  "Unlimited visas, trips & documents",
  "CSV exports of travel history",
  "Priority push reminders",
  "Cancel anytime",
];

export default function Upgrade() {
  const router = useRouter();
  const { user, refresh } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [price, setPrice] = useState<{ amount: number; currency: string }>({ amount: 4.99, currency: "gbp" });

  useEffect(() => {
    api.config()
      .then((c) => setPrice({ amount: c.premium_price_amount, currency: c.premium_price_currency }))
      .catch(() => {});
  }, []);

  const onUpgrade = async () => {
    setError(null);
    setLoading(true);
    try {
      const { checkout_url, session_id } = await api.createCheckoutSession();
      setSessionId(session_id);
      if (Platform.OS === "web") {
        window.location.href = checkout_url;
      } else {
        await WebBrowser.openBrowserAsync(checkout_url);
        // After return, poll session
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

  const symbol = price.currency === "gbp" ? "£" : price.currency === "usd" ? "$" : "€";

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
            <Text style={styles.heroTitle}>Unlock your full immigration toolkit</Text>
            <Text style={styles.heroPrice}>
              {symbol}
              {price.amount.toFixed(2)}
              <Text style={styles.heroPriceUnit}> / month</Text>
            </Text>

            <View style={{ gap: 12, marginTop: 24 }}>
              {FEATURES.map((f) => (
                <View key={f} style={styles.featureRow}>
                  <View style={styles.checkBox}>
                    <Check size={14} color="#FFFFFF" />
                  </View>
                  <Text style={styles.featureText}>{f}</Text>
                </View>
              ))}
            </View>
          </View>

          {error && <Text style={{ color: colors.dangerRed, textAlign: "center", marginTop: 12 }}>{error}</Text>}

          {user?.is_premium ? (
            <View style={{ marginTop: 16, alignItems: "center" }}>
              <Text style={{ color: colors.successGreenDark, fontWeight: "700", fontSize: 16 }}>You&apos;re already a Premium member</Text>
              <Pressable
                onPress={async () => {
                  try {
                    await api.devTogglePremium();
                    await refresh();
                  } catch (e: any) {
                    setError(e?.message);
                  }
                }}
                style={{ marginTop: 16, padding: 8 }}
                testID="upgrade-dev-downgrade-button"
              >
                <Text style={{ color: colors.mutedText, fontSize: 13 }}>Downgrade (preview only)</Text>
              </Pressable>
            </View>
          ) : (
            <View style={{ marginTop: 16, gap: 12 }}>
              <PrimaryButton
                title={`Subscribe for ${symbol}${price.amount.toFixed(2)}/mo`}
                onPress={onUpgrade}
                loading={loading}
                variant="indigo"
                testID="upgrade-subscribe-button"
              />
              <View style={styles.previewBanner}>
                <Text style={styles.previewBannerTitle}>Just want to explore Premium?</Text>
                <Text style={styles.previewBannerBody}>
                  Skip Stripe and unlock all Premium features in your preview environment. Real customers will see the Stripe flow.
                </Text>
                <Pressable
                  onPress={async () => {
                    setError(null);
                    setLoading(true);
                    try {
                      await api.devTogglePremium();
                      await refresh();
                      router.replace("/dashboard");
                    } catch (e: any) {
                      setError(e?.message);
                    } finally {
                      setLoading(false);
                    }
                  }}
                  style={styles.previewBtn}
                  testID="upgrade-try-preview-button"
                >
                  <Text style={styles.previewBtnText}>Try Premium (preview, no payment)</Text>
                </Pressable>
              </View>
              {sessionId && (
                <Pressable
                  style={{ marginTop: 4, alignSelf: "center" }}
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
                  <Text style={{ color: colors.accentIndigo, fontWeight: "700" }}>I&apos;ve completed payment — refresh</Text>
                </Pressable>
              )}
            </View>
          )}
          <Text style={styles.footnote}>Secure checkout powered by Stripe.</Text>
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
  heroTitle: { color: "#FFFFFF", fontWeight: "900", fontSize: 28, marginTop: 18, letterSpacing: -0.6 },
  heroPrice: { color: "#FFFFFF", fontWeight: "900", fontSize: 40, marginTop: 12 },
  heroPriceUnit: { color: "rgba(255,255,255,0.7)", fontWeight: "600", fontSize: 16 },
  featureRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  checkBox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.accentIndigo,
    alignItems: "center",
    justifyContent: "center",
  },
  featureText: { color: "#FFFFFF", fontSize: 15, fontWeight: "500", flex: 1 },
  footnote: { textAlign: "center", color: colors.mutedText, marginTop: 16, fontSize: 12 },
  previewBanner: {
    backgroundColor: colors.accentIndigoSoft,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "rgba(79, 70, 229, 0.25)",
  },
  previewBannerTitle: { color: colors.primaryText, fontWeight: "800", fontSize: 14 },
  previewBannerBody: { color: colors.mutedText, fontSize: 13, marginTop: 4, lineHeight: 18 },
  previewBtn: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: "center",
    marginTop: 12,
    borderWidth: 1,
    borderColor: colors.accentIndigo,
  },
  previewBtnText: { color: colors.accentIndigo, fontWeight: "700" },
});
