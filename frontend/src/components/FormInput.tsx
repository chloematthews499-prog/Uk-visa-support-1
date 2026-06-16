/**
 * Shared form input component.
 */
import { StyleSheet, Text, TextInput, View, TextInputProps } from "react-native";
import { colors } from "@/src/lib/theme";

interface Props extends TextInputProps {
  label: string;
  error?: string;
}

export function FormInput({ label, error, style, ...rest }: Props) {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[styles.input, error ? styles.inputError : null, style]}
        placeholderTextColor={colors.mutedText}
        {...rest}
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: 14 },
  label: {
    color: colors.primaryText,
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 6,
  },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.borderLight,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 16,
    color: colors.primaryText,
  },
  inputError: {
    borderColor: colors.dangerRed,
  },
  errorText: {
    color: colors.dangerRed,
    fontSize: 12,
    marginTop: 4,
  },
});
