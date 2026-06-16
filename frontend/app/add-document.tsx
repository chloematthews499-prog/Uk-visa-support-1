/**
 * Add Document screen.
 */
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { ChevronLeft } from "lucide-react-native";

import { colors } from "@/src/lib/theme";
import { FormInput } from "@/src/components/FormInput";
import { PrimaryButton } from "@/src/components/PrimaryButton";
import { api } from "@/src/lib/api";

const DOC_TYPES = ["Passport", "BRP", "Visa Letter", "ILR Decision", "Other"];

export default function AddDocument() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [docType, setDocType] = useState("Passport");
  const [expiry, setExpiry] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSave = async () => {
    if (!name.trim()) {
      setError("Name is required");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await api.createDoc({
        name: name.trim(),
        doc_type: docType,
        expiry_date: expiry || null,
        notes: notes.trim() || null,
      });
      router.back();
    } catch (e: any) {
      setError(e?.message || "Failed to save document");
    } finally {
      setLoading(false);
    }
  };

  return (
    <LinearGradient colors={[colors.bgStart, colors.bgEnd]} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} testID="add-doc-back-button">
            <ChevronLeft size={22} color={colors.primaryText} />
          </Pressable>
          <Text style={styles.headerTitle}>Add Document</Text>
          <View style={{ width: 40 }} />
        </View>
        <KeyboardAwareScrollView
          contentContainerStyle={styles.scroll}
          bottomOffset={20}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.card}>
            <FormInput label="Document name" value={name} onChangeText={setName} placeholder="e.g. My Passport" testID="doc-name" />
            <Text style={styles.label}>Type</Text>
            <View style={styles.chipGrid}>
              {DOC_TYPES.map((t) => {
                const selected = docType === t;
                return (
                  <Pressable key={t} onPress={() => setDocType(t)} style={[styles.typeChip, selected && styles.typeChipActive]} testID={`doc-type-${t}`}>
                    <Text style={selected ? styles.typeChipTextActive : styles.typeChipText}>{t}</Text>
                  </Pressable>
                );
              })}
            </View>
            <FormInput label="Expiry date (optional, YYYY-MM-DD)" value={expiry} onChangeText={setExpiry} placeholder="2030-01-15" testID="doc-expiry" />
            <FormInput label="Notes (optional)" value={notes} onChangeText={setNotes} multiline testID="doc-notes" />
            {error && <Text style={styles.error}>{error}</Text>}
            <View style={{ height: 8 }} />
            <PrimaryButton title="Save Document" onPress={onSave} loading={loading} testID="save-doc-button" />
          </View>
        </KeyboardAwareScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 24, paddingTop: 8, paddingBottom: 8 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 18, fontWeight: "800", color: colors.primaryText },
  scroll: { padding: 24, paddingBottom: 48 },
  card: { backgroundColor: colors.surface, borderRadius: 24, padding: 20 },
  label: { color: colors.primaryText, fontSize: 14, fontWeight: "600", marginBottom: 8 },
  chipGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 },
  typeChip: { backgroundColor: colors.accentIndigoSoft, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999 },
  typeChipActive: { backgroundColor: colors.primaryCta },
  typeChipText: { color: colors.primaryText, fontWeight: "600" },
  typeChipTextActive: { color: "#FFFFFF", fontWeight: "700" },
  error: { color: colors.dangerRed, marginTop: 8 },
});
