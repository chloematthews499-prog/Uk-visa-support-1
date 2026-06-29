/**
 * Splash / Router screen — decides where to send the user.
 * Order: consent gate → landing (if not logged in) → dashboard (if logged in).
 */
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";

import { useAuth } from "@/src/context/AuthContext";
import { colors } from "@/src/lib/theme";
import { hasConsented } from "./consent";

export default function Index() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [consentChecked, setConsentChecked] = useState<boolean | null>(null);

  useEffect(() => {
    hasConsented().then(setConsentChecked);
  }, []);

  useEffect(() => {
    if (loading || consentChecked === null) return;
    if (!consentChecked) {
      router.replace("/consent");
      return;
    }
    if (user) router.replace("/dashboard");
    else router.replace("/landing");
  }, [loading, user, consentChecked, router]);

  return (
    <LinearGradient colors={[colors.bgStart, colors.bgEnd]} style={styles.container}>
      <ActivityIndicator size="large" color={colors.accentIndigo} />
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center" },
});
