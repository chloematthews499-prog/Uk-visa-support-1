import { StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import { XCircle } from "lucide-react-native";

import { colors } from "@/src/lib/theme";
import { PrimaryButton } from "@/src/components/PrimaryButton";

export default function UpgradeCancel() {
  const router = useRouter();
  return (
    <LinearGradient colors={[colors.bgStart, colors.bgEnd]} style={{ flex: 1 }}>
      <SafeAreaView style={styles.container}>
        <XCircle size={56} color={colors.dangerRed} />
        <Text style={styles.title}>Checkout cancelled</Text>
        <Text style={styles.body}>No charges were made. You can subscribe anytime.</Text>
        <View style={{ width: "100%", marginTop: 24, gap: 12 }}>
          <PrimaryButton title="Back to Dashboard" onPress={() => router.replace("/dashboard")} testID="cancel-back-button" />
          <PrimaryButton title="Try Again" variant="outline" onPress={() => router.replace("/upgrade")} />
        </View>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  title: { fontSize: 26, fontWeight: "900", color: colors.primaryText, marginTop: 16, letterSpacing: -0.5 },
  body: { color: colors.mutedText, textAlign: "center", marginTop: 8, fontSize: 16 },
});
