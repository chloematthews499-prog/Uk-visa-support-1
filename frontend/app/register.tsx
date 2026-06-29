import { useState } from "react";
import { StyleSheet, Text, View, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { ChevronLeft } from "lucide-react-native";

import { useAuth } from "@/src/context/AuthContext";
import { colors } from "@/src/lib/theme";
import { FormInput } from "@/src/components/FormInput";
import { PrimaryButton } from "@/src/components/PrimaryButton";

export default function Register() {
  const router = useRouter();
  const { signUp } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async () => {
    setError(null);
    if (!email || !password) {
      setError("Email and password are required");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }
    setLoading(true);
    try {
      await signUp(email.trim(), password, name.trim() || undefined);
      router.replace("/dashboard");
    } catch (e: any) {
      setError(e?.message || "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <LinearGradient colors={[colors.bgStart, colors.bgEnd]} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <KeyboardAwareScrollView
          contentContainerStyle={styles.scroll}
          bottomOffset={20}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Pressable onPress={() => router.back()} style={styles.backBtn} testID="register-back-button">
            <ChevronLeft size={22} color={colors.primaryText} />
          </Pressable>

          <Text style={styles.title} testID="register-title">
            Create your account
          </Text>
          <Text style={styles.subtitle}>Start tracking your UK immigration timeline today</Text>

          <View style={styles.card}>
            <FormInput
              label="Full name"
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
              autoComplete="name"
              testID="register-name-input"
              placeholder="Optional"
            />
            <FormInput
              label="Email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              testID="register-email-input"
            />
            <FormInput
              label="Password (min 8 characters)"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="password-new"
              testID="register-password-input"
            />
            {error && (
              <Text style={styles.error} testID="register-error">
                {error}
              </Text>
            )}
            <View style={{ height: 8 }} />
            <PrimaryButton title="Create Account" onPress={onSubmit} loading={loading} testID="register-submit-button" />
          </View>

          <Pressable onPress={() => router.push("/privacy")} style={{ alignSelf: "center", padding: 8 }} testID="register-privacy-link">
            <Text style={{ color: colors.mutedText, fontSize: 12, textAlign: "center" }}>
              By signing up you agree to our{" "}
              <Text style={{ color: colors.accentIndigo, fontWeight: "700" }}>Terms of Service</Text>{" "}and{" "}
              <Text style={{ color: colors.accentIndigo, fontWeight: "700" }}>Privacy Policy</Text>
            </Text>
          </Pressable>

          <Pressable onPress={() => router.push("/login")} style={styles.linkBtn} testID="register-go-to-login">
            <Text style={styles.linkText}>
              Already have an account? <Text style={styles.linkBold}>Sign in</Text>
            </Text>
          </Pressable>
        </KeyboardAwareScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 24, gap: 16, flexGrow: 1 },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  title: { fontSize: 32, fontWeight: "900", color: colors.primaryText, letterSpacing: -1 },
  subtitle: { fontSize: 16, color: colors.mutedText, marginBottom: 16 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 20,
    shadowColor: "#000",
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  error: { color: colors.dangerRed, fontSize: 14, marginTop: 8 },
  linkBtn: { alignSelf: "center", marginTop: 24, padding: 8 },
  linkText: { color: colors.mutedText, fontSize: 14 },
  linkBold: { color: colors.accentIndigo, fontWeight: "700" },
});
