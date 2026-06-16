/**
 * Add Visa screen.
 */
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { ChevronLeft, Check } from "lucide-react-native";

import { colors } from "@/src/lib/theme";
import { FormInput } from "@/src/components/FormInput";
import { PrimaryButton } from "@/src/components/PrimaryButton";
import { api, VisaType, visaTypeLabel } from "@/src/lib/api";

const VISA_OPTIONS: { value: VisaType; label: string }[] = [
  { value: "skilled_worker", label: "Skilled Worker" },
  { value: "spouse", label: "Spouse" },
  { value: "graduate", label: "Graduate" },
  { value: "global_talent", label: "Global Talent" },
  { value: "student", label: "Student" },
  { value: "other", label: "Other" },
];

export default function AddVisa() {
  const router = useRouter();
  const [visaType, setVisaType] = useState<VisaType>("skilled_worker");
  const [customName, setCustomName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [visaNumber, setVisaNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validate = () => {
    if (!startDate.match(/^\d{4}-\d{2}-\d{2}$/)) return "Start date must be YYYY-MM-DD";
    if (!expiryDate.match(/^\d{4}-\d{2}-\d{2}$/)) return "Expiry date must be YYYY-MM-DD";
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
            <View style={styles.chipGrid}>
              {VISA_OPTIONS.map((o) => {
                const selected = visaType === o.value;
                return (
                  <Pressable
                    key={o.value}
                    onPress={() => setVisaType(o.value)}
                    style={[styles.typeChip, selected && styles.typeChipActive]}
                    testID={`visa-type-${o.value}`}
                  >
                    {selected && <Check size={14} color="#FFFFFF" style={{ marginRight: 6 }} />}
                    <Text style={selected ? styles.typeChipTextActive : styles.typeChipText}>{o.label}</Text>
                  </Pressable>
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

            <FormInput
              label="Start date (YYYY-MM-DD)"
              value={startDate}
              onChangeText={setStartDate}
              placeholder="2024-01-15"
              testID="visa-start-date"
              keyboardType="numbers-and-punctuation"
            />
            <FormInput
              label="Expiry date (YYYY-MM-DD)"
              value={expiryDate}
              onChangeText={setExpiryDate}
              placeholder="2029-01-15"
              testID="visa-expiry-date"
              keyboardType="numbers-and-punctuation"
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
  label: { color: colors.primaryText, fontSize: 14, fontWeight: "600", marginBottom: 8 },
  chipGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 },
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
  error: { color: colors.dangerRed, marginTop: 8 },
});
