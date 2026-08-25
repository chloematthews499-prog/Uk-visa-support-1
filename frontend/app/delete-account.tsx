/**
 * Public account-deletion page — reachable at /delete-account WITHOUT login.
 *
 * Required by Google Play Data Deletion Policy and Apple App Store Guideline 5.1.1(v):
 * users must be able to request permanent deletion of their account and data via a
 * publicly accessible URL, even if they've uninstalled the app.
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
import { CheckCircle2, ChevronLeft, Shield, Trash2, AlertTriangle } from "lucide-react-native";

import { colors } from "@/src/lib/theme";
import { Card } from "@/src/components/UI";
import { FormInput } from "@/src/components/FormInput";
import { PrimaryButton } from "@/src/components/PrimaryButton";
import { useAuth } from "@/src/context/AuthContext";
import { api } from "@/src/lib/api";

const SUPPORT_EMAIL = "ukvisasupport1@gmail.com";

export default function DeleteAccount() {
  const router = useRouter();
  const { user } = useAuth();

  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      if (user.email && !email) setEmail(user.email);
      if (user.name && !name) setName(user.name);
    }
  }, [user, email, name]);

  const validate = () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return "Please enter a valid email address";
    if (!confirmed) return "Please confirm you want to permanently delete your account";
    return null;
  };

  const onSubmit = async () => {
    const err = validate();
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await api.requestDeletion({
        email: email.trim().toLowerCase(),
        name: name.trim() || undefined,
        reason: reason.trim() || undefined,
        confirm: true,
      });
      setSent(true);
    } catch (e: any) {
      setError(e?.message || "Failed to submit. Please try again or email us directly.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <LinearGradient colors={[colors.bgStart, colors.bgEnd]} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} style={styles.backBtn} testID="delete-back">
            <ChevronLeft size={22} color={colors.primaryText} />
          </Pressable>
          <Text style={styles.headerTitle}>Delete Account</Text>
          <View style={{ width: 40 }} />
        </View>

        <KeyboardAwareScrollView
          contentContainerStyle={styles.scroll}
          bottomOffset={20}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {sent ? (
            <Card testID="delete-sent-card">
              <View style={{ alignItems: "center", paddingVertical: 16 }}>
                <View style={styles.tickWrap}>
                  <CheckCircle2 size={40} color={colors.successGreenDark} />
                </View>
                <Text style={styles.sentTitle}>Request received</Text>
                <Text style={styles.sentBody}>
                  Thanks — we&apos;ve received your deletion request for{" "}
                  <Text style={{ fontWeight: "700" }}>{email}</Text>. Your account and all
                  associated data will be permanently deleted within{" "}
                  <Text style={{ fontWeight: "700" }}>30 days</Text>. We&apos;ll email you a
                  confirmation once it&apos;s done.
                </Text>
                <PrimaryButton
                  title="Done"
                  onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
                  testID="delete-sent-back"
                />
              </View>
            </Card>
          ) : (
            <>
              {/* Hero */}
              <Card>
                <View style={{ alignItems: "center", marginBottom: 12 }}>
                  <View style={styles.heroIcon}>
                    <Trash2 size={28} color={colors.dangerRed} />
                  </View>
                  <Text style={styles.heading}>Request account deletion</Text>
                  <Text style={styles.subheading}>
                    UK Visas Checklist takes your privacy seriously. Use this page to permanently
                    delete your account and all associated data.
                  </Text>
                </View>
              </Card>

              {/* Option A — in-app */}
              <Card>
                <Text style={styles.sectionTitle}>Option 1 — Delete inside the app (fastest)</Text>
                <Text style={styles.sectionBody}>
                  1. Open the <Text style={styles.bold}>UK Visas Checklist</Text> app{"\n"}
                  2. Sign in to your account{"\n"}
                  3. Go to <Text style={styles.bold}>Settings → Delete my account</Text>{"\n"}
                  4. Confirm — your data is removed immediately
                </Text>
              </Card>

              {/* Option B — web form */}
              <Card>
                <Text style={styles.sectionTitle}>Option 2 — Request by email</Text>
                <Text style={styles.sectionBody}>
                  If you no longer have access to the app or your account, submit this form and
                  our support team will delete your data within 30 days.
                </Text>

                <View style={{ height: 12 }} />

                <FormInput
                  label="Your account email *"
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  testID="delete-email"
                />
                <FormInput
                  label="Your name (optional)"
                  value={name}
                  onChangeText={setName}
                  placeholder="Jane Doe"
                  testID="delete-name"
                />
                <FormInput
                  label="Reason (optional)"
                  value={reason}
                  onChangeText={setReason}
                  placeholder="Tell us why you're leaving — helps us improve"
                  multiline
                  numberOfLines={4}
                  testID="delete-reason"
                />

                <Pressable
                  onPress={() => setConfirmed((v) => !v)}
                  style={styles.confirmRow}
                  testID="delete-confirm-checkbox"
                >
                  <View style={[styles.checkbox, confirmed && styles.checkboxOn]}>
                    {confirmed && <CheckCircle2 size={18} color="#FFFFFF" />}
                  </View>
                  <Text style={styles.confirmText}>
                    I understand this will <Text style={styles.bold}>permanently delete</Text> my
                    account, visas, trips, documents and reminders. This cannot be undone.
                  </Text>
                </Pressable>

                {error && (
                  <Text style={styles.errorText} testID="delete-error">
                    {error}
                  </Text>
                )}

                <View style={{ height: 8 }} />
                <PrimaryButton
                  title={loading ? "Submitting…" : "Request deletion"}
                  onPress={onSubmit}
                  loading={loading}
                  testID="delete-submit"
                />
                {loading && <ActivityIndicator style={{ marginTop: 8 }} color={colors.accentIndigo} />}
              </Card>

              {/* What gets deleted */}
              <Card>
                <View style={styles.rowHeader}>
                  <Shield size={18} color={colors.accentIndigo} />
                  <Text style={styles.sectionTitle}>What we delete</Text>
                </View>
                <Text style={styles.sectionBody}>
                  ✓ Your account (email, name, password hash){"\n"}
                  ✓ All visa records you&apos;ve added{"\n"}
                  ✓ Travel history and planned trips{"\n"}
                  ✓ Document records and uploads{"\n"}
                  ✓ Notification preferences and device tokens{"\n"}
                  ✓ Family member profiles you&apos;ve added
                </Text>

                <View style={{ height: 12 }} />

                <View style={styles.rowHeader}>
                  <AlertTriangle size={18} color={colors.dangerRed} />
                  <Text style={styles.sectionTitle}>What we may retain</Text>
                </View>
                <Text style={styles.sectionBody}>
                  • Stripe payment records — retained by Stripe per legal/tax obligations (typically 7 years). We hold only your Stripe customer ID.{"\n"}
                  • Anonymised technical logs — automatically rotated within 90 days and contain no immigration data.
                </Text>
              </Card>

              {/* Contact fallback */}
              <Pressable
                onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=Delete%20my%20account`)}
                style={styles.altLink}
                testID="delete-email-fallback"
              >
                <Text style={styles.altLinkText}>
                  Prefer email? Write to <Text style={{ fontWeight: "700" }}>{SUPPORT_EMAIL}</Text>
                </Text>
              </Pressable>

              <Text style={styles.footnote}>
                UK Visas Checklist is a tracking tool and not affiliated with UK Visas and Immigration.
                For details of what we collect and how we store it, see our{" "}
                <Text
                  style={{ color: colors.accentIndigo, textDecorationLine: "underline" }}
                  onPress={() => router.push("/privacy")}
                >
                  Privacy Policy
                </Text>
                .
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
  scroll: { padding: 16, paddingBottom: 48, gap: 16 },
  heroIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  heading: { fontSize: 20, fontWeight: "900", color: colors.primaryText, letterSpacing: -0.5, textAlign: "center" },
  subheading: { color: colors.mutedText, textAlign: "center", marginTop: 6, fontSize: 14, lineHeight: 21 },
  sectionTitle: { fontSize: 16, fontWeight: "800", color: colors.primaryText, marginBottom: 6 },
  sectionBody: { color: colors.mutedText, fontSize: 14, lineHeight: 22 },
  bold: { fontWeight: "700", color: colors.primaryText },
  rowHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
  confirmRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    marginTop: 12,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.dangerRed,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  checkboxOn: { backgroundColor: colors.dangerRed, borderColor: colors.dangerRed },
  confirmText: { flex: 1, color: colors.primaryText, fontSize: 13, lineHeight: 19 },
  errorText: { color: colors.dangerRed, marginTop: 8 },
  altLink: { alignItems: "center", paddingVertical: 4 },
  altLinkText: { color: colors.mutedText, fontSize: 13 },
  footnote: {
    textAlign: "center",
    color: colors.mutedText,
    fontSize: 12,
    lineHeight: 18,
    paddingHorizontal: 12,
    marginTop: 4,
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
