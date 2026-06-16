/**
 * Stripe checkout success redirect — refreshes status & returns to dashboard.
 */
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import { CheckCircle2 } from "lucide-react-native";

import { api } from "@/src/lib/api";
import { useAuth } from "@/src/context/AuthContext";
import { colors } from "@/src/lib/theme";
import { PrimaryButton } from "@/src/components/PrimaryButton";

export default function UpgradeSuccess() {
  const { session_id } = useLocalSearchParams<{ session_id?: string }>();
  const router = useRouter();
  const { refresh } = useAuth();
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        if (session_id) await api.checkSessionStatus(session_id);
        await refresh();
        setDone(true);
      } catch (e: any) {
        setError(e?.message || "Unable to verify");
        setDone(true);
      }
    })();
  }, [session_id, refresh]);

  return (
    <LinearGradient colors={[colors.bgStart, colors.bgEnd]} style={{ flex: 1 }}>
      <SafeAreaView style={styles.container}>
        {!done ? (
          <ActivityIndicator size="large" color={colors.accentIndigo} />
        ) : (
          <>
            <View style={styles.iconBox}>
              <CheckCircle2 size={56} color={colors.successGreen} />
            </View>
            <Text style={styles.title}>Welcome to Premium</Text>
            <Text style={styles.body}>
              {error ? error : "Your subscription is active. Enjoy detailed analytics and exports."}
            </Text>
            <View style={{ width: "100%", marginTop: 24 }}>
              <PrimaryButton title="Back to Dashboard" onPress={() => router.replace("/dashboard")} testID="success-back-button" />
            </View>
          </>
        )}
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  iconBox: { marginBottom: 16 },
  title: { fontSize: 26, fontWeight: "900", color: colors.primaryText, letterSpacing: -0.5 },
  body: { color: colors.mutedText, textAlign: "center", marginTop: 8, fontSize: 16 },
});
