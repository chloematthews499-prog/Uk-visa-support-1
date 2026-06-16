/**
 * Reusable visual components for UK Visas dashboard.
 */
import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { colors } from "@/src/lib/theme";

export function Card({ children, style, testID }: { children: React.ReactNode; style?: object; testID?: string }) {
  return (
    <View style={[styles.card, style]} testID={testID}>
      {children}
    </View>
  );
}

export function StatusPill({
  label,
  variant,
  testID,
}: {
  label: string;
  variant: "active" | "open" | "low" | "high" | "urgent" | "info";
  testID?: string;
}) {
  const palette: Record<string, { bg: string; text: string }> = {
    active: { bg: colors.primaryCta, text: "#FFFFFF" },
    open: { bg: colors.dangerRed, text: "#FFFFFF" },
    low: { bg: colors.successBg, text: colors.successGreenDark },
    high: { bg: "rgba(245, 158, 11, 0.15)", text: "#B45309" },
    urgent: { bg: colors.dangerBg, text: colors.dangerRed },
    info: { bg: "rgba(79, 70, 229, 0.12)", text: colors.accentIndigo },
  };
  const p = palette[variant];
  return (
    <View style={[styles.pill, { backgroundColor: p.bg }]} testID={testID}>
      <Text style={[styles.pillText, { color: p.text }]}>{label}</Text>
    </View>
  );
}

export function ProgressBar({ value, color = colors.accentIndigo, testID }: { value: number; color?: string; testID?: string }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <View style={styles.progressTrack} testID={testID}>
      <View style={[styles.progressFill, { width: `${pct}%`, backgroundColor: color }]} />
    </View>
  );
}

export function ChipRow({
  items,
  active,
  onChange,
  testIDPrefix = "chip",
}: {
  items: { key: string; label: string }[];
  active: string;
  onChange: (k: string) => void;
  testIDPrefix?: string;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chipRow}
      style={styles.chipRowOuter}
    >
      {items.map((it) => {
        const selected = it.key === active;
        return (
          <Pressable
            key={it.key}
            onPress={() => onChange(it.key)}
            style={[styles.chip, selected ? styles.chipActive : styles.chipInactive]}
            testID={`${testIDPrefix}-${it.key}`}
          >
            <Text style={selected ? styles.chipActiveText : styles.chipInactiveText}>{it.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 20,
    shadowColor: "#000",
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    alignSelf: "flex-start",
  },
  pillText: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  progressTrack: {
    height: 8,
    backgroundColor: "#E5E7EB",
    borderRadius: 999,
    overflow: "hidden",
    width: "100%",
  },
  progressFill: {
    height: 8,
    borderRadius: 999,
  },
  chipRowOuter: {
    height: 56,
  },
  chipRow: {
    paddingHorizontal: 4,
    gap: 8,
    alignItems: "center",
    height: 56,
  },
  chip: {
    height: 40,
    paddingHorizontal: 20,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  chipActive: { backgroundColor: colors.primaryCta },
  chipInactive: { backgroundColor: "rgba(255,255,255,0.6)" },
  chipActiveText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },
  chipInactiveText: { color: colors.primaryText, fontWeight: "600", fontSize: 14 },
});
