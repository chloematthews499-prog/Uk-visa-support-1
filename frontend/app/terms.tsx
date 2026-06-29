/**
 * Terms of Service screen.
 * Edit OPERATOR_NAME and CONTACT_EMAIL at the top to personalise.
 */
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import Markdown from "react-native-markdown-display";
import { ChevronLeft, FileText, Mail } from "lucide-react-native";

import { colors } from "@/src/lib/theme";

const OPERATOR_NAME = "UK Visas Checklist";
const CONTACT_EMAIL = "ukvisasupport1@gmail.com";
const LAST_UPDATED = "29 June 2026";

const TERMS = `
## 1. Agreement

These Terms of Service ("Terms") form a legally binding agreement between you ("you", "your") and ${OPERATOR_NAME} ("we", "us", "our"), governing your use of the **UK Visas Checklist** mobile application and any related services (together, the "Service").

By creating an account, accessing or using the Service, you agree to these Terms and to our [Privacy Policy](/privacy). If you do not agree, do not use the Service.

---

## 2. What the Service is

UK Visas Checklist is an **information and tracking tool** that helps you record your UK visa details, monitor absences from the UK, view residency timelines, and read publicly available immigration guidance pulled from gov.uk.

### Important: the Service is NOT
- Legal advice
- Immigration advice
- Affiliated with UK Visas and Immigration (UKVI), the Home Office, or any UK government body
- A substitute for an OISC-registered immigration advisor or solicitor

Decisions that affect your immigration status are your own responsibility. Always consult a qualified professional for important decisions.

---

## 3. Eligibility & account

- You must be at least **18 years old** to create an account
- You agree to provide accurate, current information when registering
- You are responsible for keeping your password secure and for all activity under your account
- You agree to notify us immediately of any unauthorised access at [${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL})
- One person, one account. You may not share an account or sell access

---

## 4. Acceptable use

You agree **not** to:

- Use the Service for any unlawful purpose
- Attempt to reverse-engineer, decompile, or extract source code from the Service
- Probe, scan, or test the vulnerability of our systems without our written permission
- Interfere with or disrupt the Service or attempt to bypass our security
- Use bots, scrapers, or automated tools to access the Service
- Upload content that is illegal, abusive, fraudulent, or that infringes someone else's rights
- Resell or sublicense the Service or its content

We may suspend or terminate any account that breaches these rules.

---

## 5. Subscriptions, billing & cancellation

### Free tier
Core features are available free of charge. You can use the Service without paying.

### Premium subscription
We may offer a paid **Premium** subscription with additional features such as detailed analytics and data exports.

- Billing is handled by **Stripe Payments Europe Ltd**. We do not store card details.
- Premium auto-renews each billing period (e.g. monthly) until you cancel.
- Prices are shown in your local currency and may include VAT where applicable.
- We may change Premium prices on **30 days' notice**. The new price applies to your next renewal — you can cancel before then if you do not wish to continue.

### Cancellation
- You may cancel your Premium subscription at any time from inside the App or via Stripe.
- On cancellation, Premium remains active until the end of the current billing period; you will not be charged again.

### Refunds
- We do not provide refunds for partial billing periods.
- Statutory refund rights under UK consumer law are unaffected. Where applicable, you may have a **14-day cooling-off right** after purchase. To exercise it, email [${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL}). Note: the cooling-off right is lost once you have actively used Premium features during the 14-day period.

### Failed payments
If a payment fails, Premium features may be paused until the issue is resolved. We will notify you and give you time to update your payment method.

---

## 6. Your data

How we handle your data is set out in our [Privacy Policy](/privacy), which is incorporated into these Terms by reference.

You retain ownership of the immigration data you enter into the Service. You grant us a limited licence to store and process it solely to provide the Service to you.

---

## 7. Intellectual property

- The Service (including software, design, text, logos, and brand) is owned by ${OPERATOR_NAME} or our licensors and is protected by intellectual property laws.
- gov.uk content displayed in the Service is used under the **Open Government Licence v3.0** with attribution.
- We grant you a limited, non-exclusive, non-transferable, revocable licence to use the Service for personal, non-commercial use, subject to these Terms.
- All rights not expressly granted are reserved.

---

## 8. Third-party services

The Service relies on third parties to operate, including:

- **Stripe** — payment processing
- **Apple / Google** — push notifications, app stores
- **gov.uk** — public content via the gov.uk Content API
- Our managed database and hosting providers

Your use of these third-party services is subject to their own terms. We are not responsible for their availability or actions.

---

## 9. Disclaimers

### 9.1 The Service is not legal or immigration advice

THE SERVICE IS PROVIDED **FOR INFORMATION AND PERSONAL ORGANISATION PURPOSES ONLY**. IT IS **NOT**:
- legal advice
- immigration advice
- a substitute for advice from an OISC-registered immigration adviser or solicitor regulated by the Solicitors Regulation Authority
- a substitute for any advice or information published by gov.uk or UK Visas and Immigration (UKVI)
- guaranteed to be current, accurate, or complete

### 9.2 "AS IS" basis

THE SERVICE IS PROVIDED **"AS IS" AND "AS AVAILABLE"**, WITHOUT WARRANTIES OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING (BUT NOT LIMITED TO) ANY IMPLIED WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, ACCURACY, OR NON-INFRINGEMENT.

### 9.3 No guarantees

Without limiting the above, we do **not** warrant that:

- Eligibility dates, countdowns, absence calculations, reminders, or any other output of the Service are accurate, complete, suitable, or sufficient for any immigration decision
- The Service will be uninterrupted, secure, error-free, or free of viruses
- gov.uk content shown in the Service is current — gov.uk updates frequently and you must verify any information directly on gov.uk before acting on it
- The Service will identify every relevant rule, exception, or discretionary consideration applicable to your case

### 9.4 You are solely responsible

You are **solely responsible** for: (a) the accuracy and completeness of any information you enter into the Service; (b) independently verifying any information with gov.uk and a qualified adviser before acting on it; (c) all decisions you make about your immigration status; and (d) all consequences of those decisions.

---

## 10. Limitation of liability

**READ THIS SECTION CAREFULLY.** It limits the amount we can be required to pay you.

### 10.1 Express disclaimers about immigration outcomes

You acknowledge and agree that:

- The Service performs **mathematical date calculations** based on inputs **you provide**. The accuracy of any output depends entirely on the accuracy and completeness of your inputs.
- UK immigration rules are **complex, change frequently, and contain exceptions, discretionary elements, and case-by-case considerations** that no automated tool can fully capture.
- **We do not, and cannot, guarantee that any calculation, countdown, eligibility estimate, or reminder shown in the Service is accurate, complete, current, or sufficient for any immigration decision or application.**
- Decisions about your immigration status, visa applications, ILR, citizenship, travel timing, document gathering, or any other immigration matter are **entirely your own responsibility**, and you must independently verify all information with gov.uk and a qualified immigration adviser before acting.

### 10.2 You waive claims based on immigration outcomes

To the maximum extent permitted by law, you agree **not to bring any claim** against us — and we shall **not be liable** to you — for any of the following, whether arising in contract, tort (including negligence), breach of statutory duty, or otherwise:

- Visa refusal, curtailment, cancellation, or revocation
- Loss of immigration status, removal, deportation, or denial of re-entry to the UK
- Refused ILR, settlement, or citizenship applications
- Missed deadlines, missed renewal windows, or expired visas
- Costs of new applications, appeals, legal representation, or fees paid to UKVI or third parties
- Loss of employment, income, housing, or business opportunities resulting from any immigration outcome
- Emotional distress, reputational damage, family separation, or relocation costs
- Any indirect, incidental, consequential, special, punitive, or exemplary damages of any kind
- Any loss of data, goodwill, profits, or anticipated savings

### 10.3 Aggregate liability cap

To the maximum extent permitted by law, our **total aggregate liability** to you for **all claims** arising out of or relating to the Service, in any 12-month period, shall not exceed the **greater of**: (a) the amount you have actually paid us in the 12 months immediately preceding the event giving rise to the claim, or (b) **fifty pounds sterling (£50)**.

### 10.4 No exclusion of non-excludable liability

Nothing in these Terms limits or excludes our liability for:

- death or personal injury caused by our negligence;
- fraud or fraudulent misrepresentation;
- breach of terms implied by section 12 of the Sale of Goods Act 1979 or section 2 of the Supply of Goods and Services Act 1982;
- defective products under the Consumer Protection Act 1987; or
- any other liability that cannot lawfully be excluded under English law or applicable consumer protection law.

If any limitation in this section is held unenforceable in your jurisdiction, that limitation shall be reduced to the maximum extent permitted by applicable law, and all other limitations shall remain in full force.

---

## 11. Indemnity

To the maximum extent permitted by law, you agree to **indemnify, defend, and hold harmless** ${OPERATOR_NAME}, its owners, contractors, and agents (the "**Indemnified Parties**") from and against any and all claims, demands, actions, liabilities, losses, damages, judgments, settlements, costs, and expenses (including reasonable legal fees) arising out of or relating to: (a) your breach of these Terms; (b) your misuse of the Service; (c) your reliance on any output of the Service for any immigration decision; (d) your violation of any law or third-party right; or (e) any content or data you submit to the Service.

The Indemnified Parties may, at their option, control the defence of any matter subject to indemnification at your expense. You shall not settle any matter without our prior written consent.

---

## 12. Suspension & termination

- You may delete your account at any time from inside the App or by emailing [${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL})
- We may suspend or terminate your account if you breach these Terms, fail to pay, or for other valid reasons (e.g. legal compliance, security threats)
- On termination, your right to use the Service ends immediately
- Provisions that by their nature should survive (e.g. ownership, disclaimers, liability, governing law) will survive termination

---

## 13. Changes to the Service or these Terms

- We may update the Service from time to time, including adding, removing, or changing features
- We may modify these Terms — if changes are material, we will notify you in-app or by email at least **14 days before** they take effect
- Continued use of the Service after the changes take effect means you accept the updated Terms. If you do not agree, stop using the Service and delete your account

---

## 14. Governing law & disputes

- These Terms are governed by the laws of **England and Wales**.
- You and we both submit to the **exclusive jurisdiction of the courts of England and Wales**, except that you may bring a claim in the courts of your country of residence if you are a consumer.
- If you are a consumer in the UK or EU, you may also use the [European Commission Online Dispute Resolution platform](https://ec.europa.eu/consumers/odr/).

---

## 15. General

- **Severability**: If any part of these Terms is unenforceable, the rest remains in force.
- **No waiver**: Our failure to enforce a right is not a waiver of it.
- **Assignment**: You may not transfer your rights under these Terms without our consent. We may transfer ours.
- **Entire agreement**: These Terms (with the Privacy Policy) are the full agreement between you and us regarding the Service.

---

## 16. Contact

Questions about these Terms or the Service:

[${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL})

_Last updated: ${LAST_UPDATED}_
`;

export default function Terms() {
  const router = useRouter();
  return (
    <LinearGradient colors={[colors.bgStart, colors.bgEnd]} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} testID="terms-back-button">
            <ChevronLeft size={22} color={colors.primaryText} />
          </Pressable>
          <Text style={styles.headerTitle}>Terms of Service</Text>
          <View style={{ width: 40 }} />
        </View>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.heroCard}>
            <View style={styles.heroIcon}>
              <FileText size={28} color={colors.accentIndigo} />
            </View>
            <Text style={styles.heroTitle}>The agreement at a glance</Text>
            <Text style={styles.heroSub}>
              UK Visas Checklist is an information & tracking tool. It is not legal advice and not affiliated with UKVI. By using it, you agree to these Terms and our Privacy Policy.
            </Text>
            <Pressable
              onPress={() => Linking.openURL(`mailto:${CONTACT_EMAIL}`)}
              style={styles.contactBtn}
              testID="terms-contact-button"
            >
              <Mail size={16} color="#FFFFFF" />
              <Text style={styles.contactBtnText}>Contact us: {CONTACT_EMAIL}</Text>
            </Pressable>
          </View>

          <View style={styles.policyCard}>
            <Markdown
              style={markdownStyles}
              onLinkPress={(url) => {
                if (url === "/privacy") {
                  router.push("/privacy");
                  return false;
                }
                Linking.openURL(url);
                return false;
              }}
            >
              {TERMS}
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
