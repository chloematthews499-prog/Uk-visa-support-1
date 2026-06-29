/**
 * First-launch legal consent gate.
 * Forces the user to acknowledge "Not legal advice" before they can use the app.
 * Stores acceptance in secure storage with a timestamp + version so we have
 * evidence the user consented to a specific Terms version.
 */
import { useEffect, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { AlertTriangle, Check, FileText, Shield, ShieldAlert } from "lucide-react-native";

import { storage } from "@/src/utils/storage";
import { colors } from "@/src/lib/theme";
import { PrimaryButton } from "@/src/components/PrimaryButton";

export const CONSENT_KEY = "uk_visas_consent_v1";
export const CURRENT_CONSENT_VERSION = "1.0";

export async function hasConsented(): Promise<boolean> {
  const raw = await storage.getItem(CONSENT_KEY, "");
  if (!raw) return false;
  try {
    const obj = JSON.parse(raw as string);
    return obj.version === CURRENT_CONSENT_VERSION && obj.accepted === true;
  } catch {
    return false;
  }
}

export default function Consent() {
  const router = useRouter();
  const [checked, setChecked] = useState({ notLegal: false, ownRisk: false, verified: false });
  const [accepting, setAccepting] = useState(false);

  const allChecked = checked.notLegal && checked.ownRisk && checked.verified;

  const accept = async () => {
    setAccepting(true);
    try {
      await storage.setItem(
        CONSENT_KEY,
        JSON.stringify({
          version: CURRENT_CONSENT_VERSION,
          accepted: true,
          accepted_at: new Date().toISOString(),
        }),
      );
      router.replace("/landing");
    } catch {
      setAccepting(false);
    }
  };

  return (
    <LinearGradient colors={[colors.bgStart, colors.bgEnd]} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.iconBox}>
            <ShieldAlert size={42} color={colors.dangerRed} />
          </View>
          <Text style={styles.title}>Important — read before continuing</Text>
          <Text style={styles.intro}>
            UK Visas Checklist is a personal-organisation tool. Before you use it, please confirm you understand the
            three points below. This protects both you and us.
          </Text>

          <View style={styles.card}>
            <ConsentCheck
              icon={<AlertTriangle size={20} color={colors.dangerRed} />}
              title="This app is NOT legal or immigration advice"
              body="It is an information & date-tracking tool only. It is not, and does not replace, advice from an OISC-registered immigration adviser, solicitor, or UK Visas and Immigration (UKVI)."
              checked={checked.notLegal}
              onPress={() => setChecked((c) => ({ ...c, notLegal: !c.notLegal }))}
              testID="consent-check-not-legal"
            />
            <Divider />
            <ConsentCheck
              icon={<Shield size={20} color={colors.dangerRed} />}
              title="I use this app at my own risk"
              body="The app's countdowns, eligibility dates, and absence calculations are estimates based on the information I enter. They may be wrong. I will not rely on them alone for any immigration decision."
              checked={checked.ownRisk}
              onPress={() => setChecked((c) => ({ ...c, ownRisk: !c.ownRisk }))}
              testID="consent-check-own-risk"
            />
            <Divider />
            <ConsentCheck
              icon={<FileText size={20} color={colors.dangerRed} />}
              title="I will verify everything with gov.uk and an adviser"
              body="Before acting on any reminder, eligibility date, or guidance shown here, I will verify the current rule on gov.uk and consult a qualified immigration adviser for any decision that matters."
              checked={checked.verified}
              onPress={() => setChecked((c) => ({ ...c, verified: !c.verified }))}
              testID="consent-check-verified"
            />
          </View>

          <Text style={styles.legalLine}>
            Continuing means you accept our{" "}
            <Text style={styles.link} onPress={() => router.push("/terms")}>Terms of Service</Text> and{" "}
            <Text style={styles.link} onPress={() => router.push("/privacy")}>Privacy Policy</Text>. We will record
            your acceptance with a timestamp.
          </Text>

          <View style={{ marginTop: 16 }}>
            <PrimaryButton
              title={allChecked ? "I understand — continue" : "Tick all three to continue"}
              onPress={accept}
              disabled={!allChecked}
              loading={accepting}
              testID="consent-accept-button"
            />
          </View>

          <Pressable
            onPress={() => Linking.openURL("https://www.gov.uk/browse/visas-immigration")}
            style={{ alignSelf: "center", padding: 12, marginTop: 4 }}
            testID="consent-open-govuk"
          >
            <Text style={{ color: colors.accentIndigo, fontWeight: "600", fontSize: 13 }}>
              Open gov.uk visas & immigration
            </Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

function ConsentCheck({
  icon,
  title,
  body,
  checked,
  onPress,
  testID,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  checked: boolean;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable onPress={onPress} style={styles.checkRow} testID={testID}>
      <View style={[styles.checkBox, checked && styles.checkBoxOn]}>
        {checked && <Check size={16} color="#FFFFFF" />}
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 }}>
          {icon}
          <Text style={styles.checkTitle}>{title}</Text>
        </View>
        <Text style={styles.checkBody}>{body}</Text>
      </View>
    </Pressable>
  );
}

function Divider() {
  return <View style={{ height: 1, backgroundColor: colors.borderLight, marginVertical: 4 }} />;
}

const styles = StyleSheet.create({
  scroll: { padding: 24, paddingBottom: 48 },
  iconBox: {
    alignSelf: "center",
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.dangerBg,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
    marginBottom: 16,
    borderWidth: 2,
    borderColor: colors.dangerBorder,
  },
  title: {
    fontSize: 24,
    fontWeight: "900",
    color: colors.primaryText,
    textAlign: "center",
    letterSpacing: -0.4,
    marginBottom: 8,
  },
  intro: {
    color: colors.mutedText,
    fontSize: 14,
    textAlign: "center",
    marginBottom: 20,
    lineHeight: 21,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 16,
  },
  checkRow: { flexDirection: "row", alignItems: "flex-start", gap: 14, paddingVertical: 12 },
  checkBox: {
    width: 26,
    height: 26,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.borderLight,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  checkBoxOn: { backgroundColor: colors.accentIndigo, borderColor: colors.accentIndigo },
  checkTitle: { fontWeight: "800", color: colors.primaryText, fontSize: 14, flex: 1 },
  checkBody: { color: colors.mutedText, fontSize: 13, lineHeight: 19 },
  legalLine: {
    color: colors.mutedText,
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
    marginTop: 16,
  },
  link: { color: colors.accentIndigo, fontWeight: "700" },
});
