/**
 * Planned Trip screen — check the impact of a future trip on absence limits
 * BEFORE booking. Premium feature; free users see a locked prompt.
 */
import React, { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { AlertTriangle, CheckCircle2, ChevronLeft, Lock, Plane, TrendingUp } from "lucide-react-native";

import { colors } from "@/src/lib/theme";
import { FormInput } from "@/src/components/FormInput";
import { PrimaryButton } from "@/src/components/PrimaryButton";
import { DatePickerField } from "@/src/components/DatePickerField";
import { api, PlannedTripResult } from "@/src/lib/api";
import { useAuth } from "@/src/context/AuthContext";

export default function AddPlannedTrip() {
  const router = useRouter();
  const { user } = useAuth();
  const isPremium = !!user?.is_premium;

  const [country, setCountry] = useState("");
  const [departure, setDeparture] = useState("");
  const [returnDate, setReturnDate] = useState("");
  const [result, setResult] = useState<PlannedTripResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validate = () => {
    if (!country.trim()) return "Please enter a destination";
    if (!departure) return "Please select a departure date";
    if (!returnDate) return "Please select a return date";
    if (returnDate < departure) return "Return date can't be before departure";
    return null;
  };

  const onCheck = async () => {
    const err = validate();
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const res = await api.simulateTrip({
        country: country.trim(),
        departure_date: departure,
        return_date: returnDate,
      });
      setResult(res);
    } catch (e: any) {
      setError(e?.message || "Failed to check trip. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <LinearGradient colors={[colors.bgStart, colors.bgEnd]} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} testID="planned-trip-back">
            <ChevronLeft size={22} color={colors.primaryText} />
          </Pressable>
          <Text style={styles.headerTitle}>Check a planned trip</Text>
          <View style={{ width: 40 }} />
        </View>

        <KeyboardAwareScrollView
          contentContainerStyle={styles.scroll}
          bottomOffset={20}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {!isPremium ? (
            <View style={styles.lockCard}>
              <View style={styles.lockIconWrap}>
                <Lock size={22} color={colors.accentIndigo} />
              </View>
              <Text style={styles.lockTitle}>Planned Trip Check</Text>
              <Text style={styles.lockBody}>
                Before you book, see how a future trip will affect your rolling absence total and ILR eligibility.
              </Text>
              <PrimaryButton
                title="Unlock with Premium"
                onPress={() => router.push("/upgrade")}
                testID="planned-trip-upgrade"
              />
            </View>
          ) : (
            <>
              <View style={styles.card}>
                <View style={styles.iconTitleRow}>
                  <Plane size={22} color={colors.accentIndigo} />
                  <Text style={styles.cardTitle}>Trip details</Text>
                </View>
                <Text style={styles.hint}>
                  Estimates only. Verify UKVI rules at gov.uk before booking or travelling.
                </Text>

                <FormInput
                  label="Destination"
                  value={country}
                  onChangeText={setCountry}
                  placeholder="e.g. Spain"
                  testID="planned-trip-country"
                />
                <DatePickerField
                  label="Departure date"
                  value={departure}
                  onChange={setDeparture}
                  placeholder="Tap to select"
                  testID="planned-trip-departure"
                  maxDate={returnDate || undefined}
                />
                <DatePickerField
                  label="Return date"
                  value={returnDate}
                  onChange={setReturnDate}
                  placeholder="Tap to select"
                  testID="planned-trip-return"
                  minDate={departure || undefined}
                />

                {error && (
                  <Text style={styles.errorText} testID="planned-trip-error">
                    {error}
                  </Text>
                )}

                <View style={{ height: 8 }} />
                <PrimaryButton
                  title={loading ? "Checking..." : "Check this trip"}
                  onPress={onCheck}
                  loading={loading}
                  testID="planned-trip-check"
                />
              </View>

              {result && <ResultCard result={result} />}
            </>
          )}
        </KeyboardAwareScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

function ResultCard({ result }: { result: PlannedTripResult }) {
  const isDanger = result.verdict === "danger";
  const isWarn = result.verdict === "warn";
  const isOk = result.verdict === "ok";
  const cardColor = isDanger ? colors.dangerBg : isWarn ? "rgba(245, 158, 11, 0.1)" : colors.successBg;
  const borderColor = isDanger ? colors.dangerBorder : isWarn ? "rgba(245, 158, 11, 0.4)" : colors.successBorder;
  const textColor = isDanger ? colors.dangerRed : isWarn ? colors.warningAmber : colors.successGreenDark;
  const Icon = isDanger ? AlertTriangle : isWarn ? TrendingUp : CheckCircle2;

  return (
    <View style={[styles.resultCard, { backgroundColor: cardColor, borderColor }]} testID="planned-trip-result">
      <View style={styles.resultHeader}>
        <Icon size={22} color={textColor} />
        <Text style={[styles.resultHeadline, { color: textColor }]}>{result.headline}</Text>
      </View>

      <View style={styles.resultMetrics}>
        <Metric label="Trip length" value={`${result.trip_days} days`} />
        <Metric label="Peak 12-month absence" value={`${result.peak_12_month_days_with_trip} days`} />
        <Metric label="Rolling limit" value={`${result.limit} days`} />
        <Metric label="Remaining after trip" value={`${result.remaining_after_trip} days`} />
      </View>

      {result.peak_window_end && (
        <Text style={styles.peakWindowNote}>
          Peak window: {result.peak_window_start} → {result.peak_window_end}
        </Text>
      )}

      <Text style={styles.advisoryNote}>{result.advisory}</Text>
    </View>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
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
  iconTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 4,
  },
  cardTitle: { fontSize: 18, fontWeight: "800", color: colors.primaryText },
  hint: { color: colors.mutedText, fontSize: 12, marginBottom: 12, lineHeight: 17 },
  errorText: { color: colors.dangerRed, marginTop: 8 },
  resultCard: {
    marginTop: 16,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
  },
  resultHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
  },
  resultHeadline: { flex: 1, fontSize: 15, fontWeight: "800" },
  resultMetrics: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 4,
  },
  metric: {
    flexBasis: "47%",
    flexGrow: 1,
    backgroundColor: "rgba(255, 255, 255, 0.55)",
    borderRadius: 12,
    padding: 12,
  },
  metricLabel: { color: colors.mutedText, fontSize: 11, fontWeight: "600" },
  metricValue: { color: colors.primaryText, fontSize: 16, fontWeight: "800", marginTop: 2 },
  peakWindowNote: { color: colors.mutedText, fontSize: 12, marginTop: 12, fontStyle: "italic" },
  advisoryNote: { color: colors.mutedText, fontSize: 12, marginTop: 8, lineHeight: 17 },
  lockCard: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 24,
    alignItems: "center",
  },
  lockIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.accentIndigoSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  lockTitle: { fontSize: 20, fontWeight: "800", color: colors.primaryText, marginBottom: 8 },
  lockBody: {
    color: colors.mutedText,
    textAlign: "center",
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 20,
  },
});
