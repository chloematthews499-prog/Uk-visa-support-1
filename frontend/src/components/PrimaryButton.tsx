/**
 * Primary CTA button.
 */
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { colors } from "@/src/lib/theme";

interface Props {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: "primary" | "indigo" | "outline" | "danger";
  icon?: React.ReactNode;
  testID?: string;
}

export function PrimaryButton({ title, onPress, loading, disabled, variant = "primary", icon, testID }: Props) {
  const bg =
    variant === "indigo"
      ? colors.accentIndigo
      : variant === "outline"
      ? "transparent"
      : variant === "danger"
      ? colors.dangerRed
      : colors.primaryCta;
  const textColor = variant === "outline" ? colors.primaryText : "#FFFFFF";
  const border = variant === "outline" ? { borderWidth: 1.5, borderColor: colors.primaryText } : null;
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.85}
      style={[styles.btn, { backgroundColor: bg }, border, disabled || loading ? styles.disabled : null]}
      testID={testID}
    >
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <View style={styles.row}>
          {icon}
          <Text style={[styles.text, { color: textColor }]}>{title}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    borderRadius: 18,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  text: { fontWeight: "700", fontSize: 16 },
  disabled: { opacity: 0.6 },
});
