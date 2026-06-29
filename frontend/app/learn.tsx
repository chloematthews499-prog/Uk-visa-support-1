/**
 * Learn — Gov.uk-sourced visa information catalog.
 */
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Award,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  ExternalLink,
  Flag,
  GraduationCap,
  Heart,
  Sparkles,
  Star,
} from "lucide-react-native";

import { api, InfoCatalogItem } from "@/src/lib/api";
import { colors } from "@/src/lib/theme";
import { Card } from "@/src/components/UI";

function iconFor(key: string) {
  const sz = 22;
  const c = colors.accentIndigo;
  switch (key) {
    case "skilled_worker": return <Briefcase size={sz} color={c} />;
    case "spouse": return <Heart size={sz} color={c} />;
    case "graduate": return <GraduationCap size={sz} color={c} />;
    case "global_talent": return <Star size={sz} color={c} />;
    case "student": return <GraduationCap size={sz} color={c} />;
    case "ilr": return <Award size={sz} color={c} />;
    case "citizenship": return <Flag size={sz} color={c} />;
    case "fees": return <CreditCard size={sz} color={c} />;
    default: return <Sparkles size={sz} color={c} />;
  }
}

const CATEGORY_LABEL: Record<string, string> = {
  visa: "Visa routes",
  settlement: "Settlement",
  citizenship: "Citizenship",
  fees: "Fees & application",
};

export default function Learn() {
  const router = useRouter();
  const [items, setItems] = useState<InfoCatalogItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api.infoCatalog();
      setItems(r.items);
    } catch (e: any) {
      setError(e?.message || "Failed to load");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const grouped = (items || []).reduce<Record<string, InfoCatalogItem[]>>((acc, it) => {
    acc[it.category] = acc[it.category] || [];
    acc[it.category].push(it);
    return acc;
  }, {});

  return (
    <LinearGradient colors={[colors.bgStart, colors.bgEnd]} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} testID="learn-back-button">
            <ChevronLeft size={22} color={colors.primaryText} />
          </Pressable>
          <Text style={styles.headerTitle}>Learn</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.hero}>
            <Text style={styles.heroTitle}>UK immigration guidance</Text>
            <Text style={styles.heroSub}>Up-to-date info pulled live from gov.uk, organised for your journey.</Text>
          </View>

          {error && <Text style={{ color: colors.dangerRed, marginBottom: 12 }}>{error}</Text>}

          {!items && <ActivityIndicator color={colors.accentIndigo} style={{ marginTop: 16 }} />}

          {items && Object.keys(grouped).map((cat) => (
            <View key={cat} style={{ marginBottom: 8 }}>
              <Text style={styles.catLabel}>{CATEGORY_LABEL[cat] || cat}</Text>
              <View style={{ gap: 10 }}>
                {grouped[cat].map((it) => (
                  <Pressable
                    key={it.slug}
                    onPress={() => router.push({ pathname: "/info/[slug]", params: { slug: it.slug, title: it.title } })}
                    testID={`learn-topic-${it.key}`}
                  >
                    <Card>
                      <View style={styles.row}>
                        <View style={styles.iconCircle}>{iconFor(it.key)}</View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.itemTitle}>{it.title}</Text>
                          <Text style={styles.itemSub}>Source: gov.uk</Text>
                        </View>
                        <ChevronRight size={20} color={colors.mutedText} />
                      </View>
                    </Card>
                  </Pressable>
                ))}
              </View>
            </View>
          ))}

          <Pressable
            onPress={() => Linking.openURL("https://www.gov.uk/browse/visas-immigration")}
            style={styles.footerLink}
            testID="learn-open-govuk-button"
          >
            <ExternalLink size={16} color={colors.accentIndigo} />
            <Text style={styles.footerLinkText}>Browse all visa topics on gov.uk</Text>
          </Pressable>
          <Text style={styles.attribution}>
            Content from gov.uk, used under the Open Government Licence v3.0. UK Visas Checklist is not affiliated with UKVI.
          </Text>
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 24, paddingTop: 8, paddingBottom: 8 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 18, fontWeight: "800", color: colors.primaryText },
  scroll: { padding: 24, paddingBottom: 48 },
  hero: { marginBottom: 20 },
  heroTitle: { fontSize: 28, fontWeight: "900", color: colors.primaryText, letterSpacing: -0.6 },
  heroSub: { color: colors.mutedText, marginTop: 6, fontSize: 15, lineHeight: 22 },
  catLabel: {
    color: colors.mutedText,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1.2,
    textTransform: "uppercase",
    marginBottom: 8,
    marginTop: 8,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 14 },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.accentIndigoSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  itemTitle: { fontSize: 15, fontWeight: "800", color: colors.primaryText },
  itemSub: { color: colors.mutedText, fontSize: 12, marginTop: 2 },
  footerLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 20,
    padding: 12,
  },
  footerLinkText: { color: colors.accentIndigo, fontWeight: "700" },
  attribution: { textAlign: "center", color: colors.mutedText, fontSize: 11, marginTop: 8, lineHeight: 16 },
});
