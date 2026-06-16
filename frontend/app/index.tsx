/**
 * Splash / Router screen — decides where to send the user.
 */
import { useEffect } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";

import { useAuth } from "@/src/context/AuthContext";
import { colors } from "@/src/lib/theme";

export default function Index() {
  const router = useRouter();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (user) router.replace("/dashboard");
    else router.replace("/landing");
  }, [loading, user, router]);

  return (
    <LinearGradient colors={[colors.bgStart, colors.bgEnd]} style={styles.container}>
      <ActivityIndicator size="large" color={colors.accentIndigo} />
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center" },
});
