/**
 * Add Visa screen.
 */
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { ChevronLeft, Check, Info } from "lucide-react-native";

import { colors } from "@/src/lib/theme";
import { FormInput } from "@/src/components/FormInput";
import { PrimaryButton } from "@/src/components/PrimaryButton";
import { DatePickerField } from "@/src/components/DatePickerField";
import { api, VisaType, VisaTrack, visaTypeLabel } from "@/src/lib/api";

const VISA_OPTIONS: { value: VisaType; label: string; slug?: string }[] = [
  { value: "skilled_worker", label: "Skilled Worker", slug: "skilled-worker-visa" },
  { value: "spouse", label: "Spouse", slug: "uk-family-visa" },
  { value: "graduate", label: "Graduate", slug: "graduate-visa" },
  { value: "global_talent", label: "Global Talent", slug: "global-talent" },
  { value: "student", label: "Student", slug: "student-visa" },
  { value: "other", label: "Other" },
];

export default function AddVisa() {
  const router = useRouter();
  const [visaType, setVisaType] = useState<VisaType>("skilled_worker");
  const [visaTrack, setVisaTrack] = useState<VisaTrack>("exceptional_talent");
  const [customName, setCustomName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [visaNumber, setVisaNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validate = () => {
    if (!startDate.match(/^\d{4}-\d{2}-\d{2}$/)) return "Please select a start date";
    if (!expiryDate.match(/^\d{4}-\d{2}-\d{2}$/)) return "Please select an expiry date";
    if (expiryDate <= startDate) return "Expiry date must be after start date";
    if (visaType === "other" && !customName.trim()) return "Please name your visa";
    return null;
  };

  const onSave = async () => {
    const err = validate();
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await api.createVisa({
        visa_type: visaType,
        visa_name: visaType === "other" ? customName.trim() : null,
        visa_track: visaType === "global_talent" ? visaTrack : null,
        start_date: startDate,
        expiry_date: expiryDate,
        visa_number: visaNumber.trim() || null,
        notes: notes.trim() || null,
        is_active: true,
      });
      router.back();
    } catch (e: any) {
      setError(e?.message || "Failed to save visa");
    } finally {
      setLoading(false);
    }
  };

  return (
    <LinearGradient colors={[colors.bgStart, colors.bgEnd]} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} testID="add-visa-back-button">
            <ChevronLeft size={22} color={colors.primaryText} />
          </Pressable>
          <Text style={styles.headerTitle}>Add Visa</Text>
          <View style={{ width: 40 }} />
        </View>

        <KeyboardAwareScrollView
          contentContainerStyle={styles.scroll}
          bottomOffset={20}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.card}>
            <Text style={styles.label}>Visa type</Text>
            <Text style={styles.hint}>Tap a type to select. Tap the <Text style={{ fontWeight: "700" }}>(i)</Text> to read the official gov.uk requirements.</Text>
            <View style={styles.chipGrid}>
              {VISA_OPTIONS.map((o) => {
                const selected = visaType === o.value;
                return (
                  <View key={o.value} style={styles.chipWrap}>
                    <Pressable
                      onPress={() => setVisaType(o.value)}
                      style={[styles.typeChip, selected && styles.typeChipActive]}
                      testID={`visa-type-${o.value}`}
                    >
                      {selected && <Check size={14} color="#FFFFFF" style={{ marginRight: 6 }} />}
                      <Text style={selected ? styles.typeChipTextActive : styles.typeChipText}>{o.label}</Text>
                    </Pressable>
                    {o.slug && (
                      <Pressable
                        onPress={() =>
                          router.push({
                            pathname: "/info/[slug]",
                            params: { slug: o.slug as string, title: o.label },
                          })
                        }
                        style={styles.infoBtn}
                        hitSlop={8}
                        testID={`visa-type-info-${o.value}`}
                      >
                        <Info size={14} color={colors.accentIndigo} />
                      </Pressable>
                    )}
                  </View>
                );
              })}
            </View>

            {visaType === "other" && (
              <FormInput
                label="Visa name"
                value={customName}
                onChangeText={setCustomName}
                placeholder="e.g. Ancestry Visa"
                testID="visa-custom-name"
              />
            )}

            {visaType === "global_talent" && (
              <View style={styles.trackBox} testID="visa-track-section">
                <Text style={styles.label}>Endorsement type</Text>
                <Text style={styles.hint}>
                  Global Talent has two paths to ILR. Pick the one that matches your Home Office decision letter.
                </Text>
                <View style={styles.trackRow}>
                  {[
                    { value: "exceptional_talent" as VisaTrack, label: "Exceptional Talent", years: "3 years to ILR" },
                    { value: "exceptional_promise" as VisaTrack, label: "Exceptional Promise", years: "5 years to ILR" },
                  ].map((opt) => {
                    const selected = visaTrack === opt.value;
                    return (
                      <Pressable
                        key={opt.value}
                        onPress={() => setVisaTrack(opt.value)}
                        style={[styles.trackChip, selected && styles.trackChipActive]}
                        testID={`visa-track-${opt.value}`}
                      >
                        {selected && <Check size={14} color="#FFFFFF" style={{ marginRight: 6 }} />}
                        <View style={{ flexShrink: 1 }}>
                          <Text style={selected ? styles.trackChipTitleActive : styles.trackChipTitle}>{opt.label}</Text>
                          <Text style={selected ? styles.trackChipSubtitleActive : styles.trackChipSubtitle}>{opt.years}</Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}

            <DatePickerField
              label="Start date"
              value={startDate}
              onChange={setStartDate}
              placeholder="Tap to select start date"
              testID="visa-start-date"
              maxDate={expiryDate || undefined}
            />
            <DatePickerField
              label="Expiry date"
              value={expiryDate}
              onChange={setExpiryDate}
              placeholder="Tap to select expiry date"
              testID="visa-expiry-date"
              minDate={startDate || undefined}
            />
            <FormInput
              label="Visa / BRP number (optional)"
              value={visaNumber}
              onChangeText={setVisaNumber}
              placeholder="Optional"
              testID="visa-number"
            />
            <FormInput
              label="Notes (optional)"
              value={notes}
              onChangeText={setNotes}
              placeholder="Anything you want to remember"
              multiline
              testID="visa-notes"
            />

            {error && <Text style={styles.error} testID="add-visa-error">{error}</Text>}

            <View style={{ height: 8 }} />
            <PrimaryButton title="Save Visa" onPress={onSave} loading={loading} testID="save-visa-button" />
          </View>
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
  card: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 20,
  },
  label: { color: colors.primaryText, fontSize: 14, fontWeight: "600", marginBottom: 4 },
  hint: { color: colors.mutedText, fontSize: 12, marginBottom: 10, lineHeight: 17 },
  chipGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 },
  chipWrap: { flexDirection: "row", alignItems: "center", gap: 4 },
  typeChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.accentIndigoSoft,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
  },
  typeChipActive: { backgroundColor: colors.primaryCta },
  typeChipText: { color: colors.primaryText, fontWeight: "600" },
  typeChipTextActive: { color: "#FFFFFF", fontWeight: "700" },
  infoBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: colors.accentIndigo,
    alignItems: "center",
    justifyContent: "center",
  },
  error: { color: colors.dangerRed, marginTop: 8 },
  trackBox: {
    marginBottom: 4,
    paddingTop: 4,
  },
  trackRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 6,
    marginBottom: 6,
    flexWrap: "wrap",
  },
  trackChip: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    minWidth: 140,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  trackChipActive: {
    backgroundColor: colors.primaryCta,
    borderColor: colors.primaryCta,
  },
  trackChipTitle: {
    color: colors.primaryText,
    fontWeight: "700",
    fontSize: 14,
  },
  trackChipTitleActive: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 14,
  },
  trackChipSubtitle: {
    color: colors.mutedText,
    fontSize: 12,
    marginTop: 2,
  },
  trackChipSubtitleActive: {
    color: "#E0EAFF",
    fontSize: 12,
    marginTop: 2,
  },
});
