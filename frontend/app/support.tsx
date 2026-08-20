/**
 * Support / contact page — in-app form that emails our support inbox.
 * No mailto: reliance; uses backend POST /api/support/contact.
 */
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { CheckCircle2, ChevronLeft, Mail } from "lucide-react-native";

import { colors } from "@/src/lib/theme";
import { Card } from "@/src/components/UI";
import { FormInput } from "@/src/components/FormInput";
import { PrimaryButton } from "@/src/components/PrimaryButton";
import { useAuth } from "@/src/context/AuthContext";
import { api } from "@/src/lib/api";

const TOPICS = ["General", "Account & Billing", "Bug report", "Feature request", "Immigration data question"];

export default function Support() {
  const router = useRouter();
  const { user } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState<string>("General");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      if (user.name && !name) setName(user.name);
      if (user.email && !email) setEmail(user.email);
    }
  }, [user, name, email]);

  const validate = () => {
    if (!name.trim()) return "Please enter your name";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return "Please enter a valid email address";
    if (message.trim().length < 5) return "Please write a message of at least 5 characters";
    return null;
  };

  const onSend = async () => {
    const err = validate();
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await api.contactSupport({
        name: name.trim(),
        email: email.trim(),
        message: message.trim(),
        topic,
      });
      setSent(true);
    } catch (e: any) {
      setError(e?.message || "Failed to send. Please try again or email us directly.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <LinearGradient colors={[colors.bgStart, colors.bgEnd]} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} testID="support-back">
            <ChevronLeft size={22} color={colors.primaryText} />
          </Pressable>
          <Text style={styles.headerTitle}>Support</Text>
          <View style={{ width: 40 }} />
        </View>

        <KeyboardAwareScrollView
          contentContainerStyle={styles.scroll}
          bottomOffset={20}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {sent ? (
            <Card testID="support-sent-card">
              <View style={{ alignItems: "center", paddingVertical: 16 }}>
                <View style={styles.tickWrap}>
                  <CheckCircle2 size={40} color={colors.successGreenDark} />
                </View>
                <Text style={styles.sentTitle}>Message sent</Text>
                <Text style={styles.sentBody}>
                  Thanks {name.split(" ")[0] || "there"} — we&apos;ll get back to you at{" "}
                  <Text style={{ fontWeight: "700" }}>{email}</Text> as soon as we can.
                </Text>
                <PrimaryButton
                  title="Back to app"
                  onPress={() => router.back()}
                  testID="support-sent-back"
                />
              </View>
            </Card>
          ) : (
            <>
              <Card>
                <View style={{ alignItems: "center", marginBottom: 12 }}>
                  <Mail size={28} color={colors.accentIndigo} />
                  <Text style={styles.heading}>We&apos;re here to help</Text>
                  <Text style={styles.subheading}>
                    Fill in the form below and our team will reply to your email.
                  </Text>
                </View>

                <FormInput
                  label="Your name"
                  value={name}
                  onChangeText={setName}
                  placeholder="Jane Doe"
                  testID="support-name"
                />
                <FormInput
                  label="Your email"
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  testID="support-email"
                />

                <Text style={styles.label}>Topic</Text>
                <View style={styles.topicRow}>
                  {TOPICS.map((t) => {
                    const selected = topic === t;
                    return (
                      <Pressable
                        key={t}
                        onPress={() => setTopic(t)}
                        style={[styles.topicChip, selected && styles.topicChipActive]}
                        testID={`support-topic-${t.replace(/\s+/g, "-").toLowerCase()}`}
                      >
                        <Text style={selected ? styles.topicChipTextActive : styles.topicChipText}>{t}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                <FormInput
                  label="Message"
                  value={message}
                  onChangeText={setMessage}
                  placeholder="Tell us what's going on…"
                  multiline
                  numberOfLines={6}
                  testID="support-message"
                />

                {error && (
                  <Text style={styles.errorText} testID="support-error">
                    {error}
                  </Text>
                )}

                <View style={{ height: 8 }} />
                <PrimaryButton
                  title={loading ? "Sending…" : "Send message"}
                  onPress={onSend}
                  loading={loading}
                  testID="support-send"
                />
                {loading && <ActivityIndicator style={{ marginTop: 8 }} color={colors.accentIndigo} />}
              </Card>

              <Pressable
                onPress={() => Linking.openURL("mailto:ukvisasupport1@gmail.com")}
                style={styles.altLink}
                testID="support-email-fallback"
              >
                <Text style={styles.altLinkText}>
                  Or email us directly at{" "}
                  <Text style={{ fontWeight: "700" }}>ukvisasupport1@gmail.com</Text>
                </Text>
              </Pressable>

              <Text style={styles.footnote}>
                UK Visas Checklist is a tracking tool. For legal immigration advice, please consult an OISC-registered immigration adviser.
              </Text>
            </>
          )}
        </KeyboardAwareScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 8,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { fontSize: 18, fontWeight: "800", color: colors.primaryText },
  scroll: { padding: 24, paddingBottom: 48 },
  heading: { fontSize: 18, fontWeight: "800", color: colors.primaryText, marginTop: 8 },
  subheading: { color: colors.mutedText, textAlign: "center", marginTop: 6, fontSize: 13, lineHeight: 19 },
  label: {
    color: colors.primaryText,
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 6,
    marginTop: 4,
  },
  topicRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  topicChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  topicChipActive: {
    backgroundColor: colors.accentIndigo,
    borderColor: colors.accentIndigo,
  },
  topicChipText: { color: colors.primaryText, fontWeight: "600", fontSize: 12 },
  topicChipTextActive: { color: "#FFFFFF", fontWeight: "700", fontSize: 12 },
  errorText: { color: colors.dangerRed, marginTop: 8 },
  altLink: {
    alignItems: "center",
    paddingVertical: 14,
  },
  altLinkText: { color: colors.mutedText, fontSize: 13 },
  footnote: {
    textAlign: "center",
    color: colors.mutedText,
    fontSize: 12,
    lineHeight: 18,
    paddingHorizontal: 12,
  },
  tickWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colors.successBg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  sentTitle: { fontSize: 20, fontWeight: "800", color: colors.primaryText, marginBottom: 8 },
  sentBody: {
    color: colors.mutedText,
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginBottom: 20,
    paddingHorizontal: 12,
  },
});
