/**
 * Add Trip (UK absence) screen.
 */
import { useState } from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { ChevronLeft } from "lucide-react-native";

import { colors } from "@/src/lib/theme";
import { FormInput } from "@/src/components/FormInput";
import { PrimaryButton } from "@/src/components/PrimaryButton";
import { DatePickerField } from "@/src/components/DatePickerField";
import { api } from "@/src/lib/api";

export default function AddTrip() {
  const router = useRouter();
  const [country, setCountry] = useState("");
  const [departure, setDeparture] = useState("");
  const [returnDate, setReturnDate] = useState("");
  const [stillAway, setStillAway] = useState(false);
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validate = () => {
    if (!country.trim()) return "Country is required";
    if (!departure.match(/^\d{4}-\d{2}-\d{2}$/)) return "Please select a departure date";
    if (!stillAway && !returnDate.match(/^\d{4}-\d{2}-\d{2}$/)) return "Please select a return date";
    if (!stillAway && returnDate < departure) return "Return date can't be before departure";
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
      await api.createTrip({
        country: country.trim(),
        departure_date: departure,
        return_date: stillAway ? null : returnDate,
        reason: reason.trim() || null,
        notes: notes.trim() || null,
      });
      router.back();
    } catch (e: any) {
      setError(e?.message || "Failed to save trip");
    } finally {
      setLoading(false);
    }
  };

  return (
    <LinearGradient colors={[colors.bgStart, colors.bgEnd]} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} testID="add-trip-back-button">
            <ChevronLeft size={22} color={colors.primaryText} />
          </Pressable>
          <Text style={styles.headerTitle}>Add Trip</Text>
          <View style={{ width: 40 }} />
        </View>
        <KeyboardAwareScrollView
          contentContainerStyle={styles.scroll}
          bottomOffset={20}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.card}>
            <FormInput label="Country / destination" value={country} onChangeText={setCountry} placeholder="e.g. India" testID="trip-country" />
            <DatePickerField
              label="Departure date"
              value={departure}
              onChange={setDeparture}
              placeholder="Tap to select departure date"
              testID="trip-departure-date"
              maxDate={!stillAway && returnDate ? returnDate : undefined}
            />
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <Text style={{ color: colors.primaryText, fontWeight: "600" }}>I&apos;m still outside the UK</Text>
              <Switch value={stillAway} onValueChange={setStillAway} testID="trip-still-away-switch" />
            </View>
            {!stillAway && (
              <DatePickerField
                label="Return date"
                value={returnDate}
                onChange={setReturnDate}
                placeholder="Tap to select return date"
                testID="trip-return-date"
                minDate={departure || undefined}
              />
            )}
            <FormInput label="Reason (optional)" value={reason} onChangeText={setReason} placeholder="Holiday, work, family..." testID="trip-reason" />
            <FormInput label="Notes (optional)" value={notes} onChangeText={setNotes} multiline placeholder="Any extra details" testID="trip-notes" />
            {error && <Text style={styles.error} testID="add-trip-error">{error}</Text>}
            <View style={{ height: 8 }} />
            <PrimaryButton title="Save Trip" onPress={onSave} loading={loading} testID="save-trip-button" />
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
  error: { color: colors.dangerRed, marginTop: 8 },
});
