/**
 * Reusable footer disclaimer for content screens.
 * Keeps "Not legal advice" visible across the app.
 */
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Info } from "lucide-react-native";

import { colors } from "@/src/lib/theme";

export function LegalFooter({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  return (
    <View style={[styles.box, compact && styles.compact]} testID="legal-footer">
      <Info size={14} color={colors.mutedText} />
      <Text style={styles.text}>
        Estimates only. Not legal advice. Always verify with{" "}
        <Text style={styles.link} onPress={() => router.push("/info/skilled-worker-visa" as never)}>gov.uk</Text>
        {" "}and a qualified immigration adviser.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginTop: 12,
    marginHorizontal: 16,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.6)",
  },
  compact: { marginTop: 4, paddingVertical: 6 },
  text: { flex: 1, color: colors.mutedText, fontSize: 11, lineHeight: 16 },
  link: { color: colors.accentIndigo, fontWeight: "700" },
});
