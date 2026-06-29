/**
 * Privacy Policy screen.
 * Edit OPERATOR_NAME and CONTACT_EMAIL below to personalise.
 */
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import Markdown from "react-native-markdown-display";
import { ChevronLeft, Mail, Shield } from "lucide-react-native";

import { colors } from "@/src/lib/theme";

const OPERATOR_NAME = "UK Visas Checklist";
const CONTACT_EMAIL = "ukvisasupport1@gmail.com";
const LAST_UPDATED = "29 June 2026";

const POLICY = `
## 1. Who we are

${OPERATOR_NAME} ("we", "us", "our") operates the **UK Visas Checklist** mobile application ("the App").

For the purposes of UK data protection law (UK GDPR + Data Protection Act 2018), we are the **data controller** for personal data you provide to the App.

**Privacy contact:** [${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL})

---

## 2. What data we collect

We only collect data we need to help you track your UK immigration journey.

### Account data
- Email address
- Password (stored as a one-way bcrypt hash — we never see or store your actual password)
- Optional display name

### Immigration data you enter
- Visa type, start and expiry dates, BRP / visa numbers, notes
- Travel history: dates, destinations, reasons for travel
- Document records (name, type, expiry, optional base64-encoded files you choose to upload)

### Device data
- Push notification token (if you enable notifications) — used solely to deliver reminders
- Approximate platform identifier (iOS / Android)

### Payment data
- We use **Stripe** to process subscription payments. Card numbers, billing addresses and payment metadata are sent **directly from your device to Stripe** and never reach our servers.
- We store only the Stripe customer ID and subscription status returned by Stripe.

### Usage data
- Basic technical logs (timestamps, error traces) to keep the service running. These do not contain your immigration data.

---

## 3. What we don't collect

- We do **not** sell or share your data with advertisers or data brokers.
- We do **not** collect biometric data, location data, contacts, or browsing history.
- We do **not** send your personal data to gov.uk or any government body. The App fetches public visa-guidance pages from gov.uk one-way; nothing about you is sent in return.

---

## 4. Why we process your data (lawful bases)

| Purpose | Lawful basis (UK GDPR) |
| --- | --- |
| Create and run your account, store your visa records | Contract (Art. 6(1)(b)) |
| Send visa-expiry and ILR-milestone reminders | Consent (Art. 6(1)(a)) — you can disable notifications anytime |
| Bill subscriptions via Stripe | Contract (Art. 6(1)(b)) |
| Detect abuse, keep the service secure | Legitimate interest (Art. 6(1)(f)) |
| Comply with legal obligations (e.g. responding to lawful requests) | Legal obligation (Art. 6(1)(c)) |

---

## 5. Who we share data with

We share the minimum necessary data with these processors:

- **MongoDB Atlas / our managed database host** — stores your account and immigration records
- **Stripe Payments Europe Ltd** — processes subscription payments ([Stripe Privacy Policy](https://stripe.com/gb/privacy))
- **Apple / Google push services (APNs / FCM)** — delivers push notifications to your device
- **gov.uk Content API** — we fetch public guidance pages only. No personal data is sent.

We do not share your data for marketing or advertising.

---

## 6. International transfers

If any processor stores data outside the UK or EEA, we rely on the UK International Data Transfer Agreement (IDTA) or Standard Contractual Clauses (SCCs) to ensure equivalent protection.

---

## 7. How long we keep your data

- Account + immigration records: **for as long as your account exists**
- After you delete your account: we permanently delete your data within **30 days**
- Stripe payment records: retained by Stripe per their legal/tax obligations (typically 7 years)
- Technical logs: rotated within **90 days**

---

## 8. Your rights

Under UK GDPR you have the right to:

- **Access** the personal data we hold about you
- **Rectify** inaccurate data
- **Erase** your data ("right to be forgotten")
- **Restrict** or **object** to processing
- **Portability** — receive your data in a machine-readable format
- **Withdraw consent** for anything you previously consented to (e.g. push notifications)
- **Lodge a complaint** with the UK Information Commissioner's Office: [ico.org.uk](https://ico.org.uk/make-a-complaint/)

To exercise any of these rights, email [${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL}). We respond within **30 days**.

---

## 9. Security

- Passwords are hashed with bcrypt
- Auth tokens are stored in your device's secure storage (Keychain on iOS, Keystore on Android)
- All API traffic is over HTTPS / TLS
- Database access is restricted to authorised systems only

No system is 100% secure. If we ever experience a personal-data breach that risks your rights, we will notify the ICO within 72 hours and let affected users know without undue delay.

---

## 10. Children

The App is not directed at children under 13. We do not knowingly collect data from children under 13. If you believe a child has provided us data, contact us and we will delete it.

---

## 11. Important disclaimer

UK Visas Checklist is an **information and tracking tool**. It is **not** legal advice, and we are **not** affiliated with UK Visas and Immigration, the Home Office, or any UK government body. For decisions that affect your immigration status, always consult an OISC-registered immigration advisor or solicitor.

---

## 12. Changes to this policy

We may update this policy from time to time. When we make material changes we will notify you in-app and update the "Last updated" date. Continued use of the App after a change means you accept the updated policy.

---

## 13. Contact

Questions about this policy, your data, or to exercise any of your rights:

[${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL})

_Last updated: ${LAST_UPDATED}_
`;

export default function Privacy() {
  const router = useRouter();
  return (
    <LinearGradient colors={[colors.bgStart, colors.bgEnd]} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} testID="privacy-back-button">
            <ChevronLeft size={22} color={colors.primaryText} />
          </Pressable>
          <Text style={styles.headerTitle}>Privacy Policy</Text>
          <View style={{ width: 40 }} />
        </View>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.heroCard}>
            <View style={styles.heroIcon}>
              <Shield size={28} color={colors.accentIndigo} />
            </View>
            <Text style={styles.heroTitle}>Your data, your control</Text>
            <Text style={styles.heroSub}>
              We collect the minimum needed to track your UK immigration journey. We never sell your data, and we never share it for advertising.
            </Text>
            <Pressable
              onPress={() => Linking.openURL(`mailto:${CONTACT_EMAIL}`)}
              style={styles.contactBtn}
              testID="privacy-contact-button"
            >
              <Mail size={16} color="#FFFFFF" />
              <Text style={styles.contactBtnText}>Contact us: {CONTACT_EMAIL}</Text>
            </Pressable>
          </View>

          <View style={styles.policyCard}>
            <Markdown style={markdownStyles} onLinkPress={(url) => { Linking.openURL(url); return false; }}>
              {POLICY}
            </Markdown>
          </View>

          <Text style={styles.footnote}>
            UK Visas Checklist is not affiliated with UK Visas and Immigration. Not legal advice.
          </Text>
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const markdownStyles = {
  body: { color: colors.primaryText, fontSize: 15, lineHeight: 23 },
  heading1: { color: colors.primaryText, fontSize: 22, fontWeight: "800" as const, marginTop: 20, marginBottom: 10 },
  heading2: { color: colors.primaryText, fontSize: 18, fontWeight: "800" as const, marginTop: 18, marginBottom: 8 },
  heading3: { color: colors.primaryText, fontSize: 16, fontWeight: "700" as const, marginTop: 12, marginBottom: 6 },
  paragraph: { marginTop: 0, marginBottom: 10 },
  list_item: { marginBottom: 6 },
  bullet_list_icon: { color: colors.accentIndigo },
  ordered_list_icon: { color: colors.accentIndigo, fontWeight: "700" as const },
  link: { color: colors.accentIndigo, textDecorationLine: "underline" as const },
  strong: { fontWeight: "700" as const, color: colors.primaryText },
  hr: { backgroundColor: colors.borderLight, height: 1, marginVertical: 12 },
  table: { borderColor: colors.borderLight, marginVertical: 8 },
  th: { fontWeight: "700" as const, padding: 8, backgroundColor: colors.accentIndigoSoft },
  td: { padding: 8 },
  blockquote: {
    backgroundColor: colors.accentIndigoSoft,
    borderLeftColor: colors.accentIndigo,
    borderLeftWidth: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
};

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 8,
  },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 18, fontWeight: "800", color: colors.primaryText },
  scroll: { padding: 16, paddingBottom: 48 },
  heroCard: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 20,
    alignItems: "center",
    shadowColor: "#000",
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  heroIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.accentIndigoSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  heroTitle: { fontSize: 20, fontWeight: "900", color: colors.primaryText, letterSpacing: -0.5 },
  heroSub: { color: colors.mutedText, textAlign: "center", marginTop: 8, fontSize: 14, lineHeight: 21 },
  contactBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.primaryCta,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginTop: 16,
  },
  contactBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 13 },
  policyCard: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 20,
    marginTop: 16,
    shadowColor: "#000",
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  footnote: {
    textAlign: "center",
    color: colors.mutedText,
    fontSize: 12,
    marginTop: 16,
    lineHeight: 18,
  },
});
