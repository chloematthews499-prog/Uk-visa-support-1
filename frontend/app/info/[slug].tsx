/**
 * Info topic detail screen — gov.uk content for a slug.
 */
import { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import Markdown from "react-native-markdown-display";
import { ChevronLeft, ExternalLink, Info } from "lucide-react-native";

import { api, InfoTopic } from "@/src/lib/api";
import { colors } from "@/src/lib/theme";
import { Card } from "@/src/components/UI";

export default function InfoDetail() {
  const router = useRouter();
  const { slug, title } = useLocalSearchParams<{ slug: string; title?: string }>();
  const [data, setData] = useState<InfoTopic | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openSection, setOpenSection] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    (async () => {
      try {
        const d = await api.infoTopic(slug);
        setData(d);
        if (d.sections.length > 0) setOpenSection(d.sections[0].id);
      } catch (e: any) {
        setError(e?.message || "Failed to load");
      }
    })();
  }, [slug]);

  const headerTitle = data?.title || title || "Info";

  return (
    <LinearGradient colors={[colors.bgStart, colors.bgEnd]} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} testID="info-back-button">
            <ChevronLeft size={22} color={colors.primaryText} />
          </Pressable>
          <Text style={styles.headerTitle} numberOfLines={1}>{headerTitle}</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView contentContainerStyle={styles.scroll} testID="info-detail-scroll">
          {!data && !error && <ActivityIndicator color={colors.accentIndigo} style={{ marginTop: 24 }} />}
          {error && <Text style={{ color: colors.dangerRed, marginTop: 16 }}>{error}</Text>}

          {data && (
            <>
              <Card testID="info-summary-card">
                <Text style={styles.title}>{data.title}</Text>
                {data.description ? <Text style={styles.description}>{data.description}</Text> : null}

                <View style={styles.attributionBox}>
                  <Info size={16} color={colors.accentIndigo} />
                  <Text style={styles.attributionText}>
                    {data.attribution}
                  </Text>
                </View>

                <Pressable
                  onPress={() => Linking.openURL(data.source_url)}
                  style={styles.openGovBtn}
                  testID="info-open-govuk-button"
                >
                  <Text style={styles.openGovBtnText}>Open on gov.uk</Text>
                  <ExternalLink size={16} color="#FFFFFF" />
                </Pressable>
              </Card>

              <View style={{ height: 16 }} />

              {data.sections.map((s) => {
                const isOpen = openSection === s.id;
                return (
                  <Card key={s.id} style={{ marginBottom: 12 }} testID={`info-section-${s.id}`}>
                    <Pressable onPress={() => setOpenSection(isOpen ? null : s.id)}>
                      <View style={styles.sectionHeader}>
                        <Text style={styles.sectionTitle}>{s.title}</Text>
                        <Text style={styles.sectionToggle}>{isOpen ? "−" : "+"}</Text>
                      </View>
                    </Pressable>
                    {isOpen && (
                      <View style={{ paddingTop: 12 }}>
                        <Markdown style={markdownStyles} onLinkPress={(url) => { Linking.openURL(url); return false; }}>
                          {s.body_md}
                        </Markdown>
                      </View>
                    )}
                  </Card>
                );
              })}

              {data.updated_at && (
                <Text style={styles.updatedAt}>
                  Last updated on gov.uk: {new Date(data.updated_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}
                </Text>
              )}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const markdownStyles = {
  body: { color: colors.primaryText, fontSize: 15, lineHeight: 22 },
  heading1: { color: colors.primaryText, fontSize: 20, fontWeight: "800" as const, marginTop: 12, marginBottom: 8 },
  heading2: { color: colors.primaryText, fontSize: 18, fontWeight: "800" as const, marginTop: 12, marginBottom: 6 },
  heading3: { color: colors.primaryText, fontSize: 16, fontWeight: "700" as const, marginTop: 10, marginBottom: 4 },
  paragraph: { marginTop: 0, marginBottom: 10 },
  list_item: { marginBottom: 4 },
  bullet_list_icon: { color: colors.accentIndigo },
  ordered_list_icon: { color: colors.accentIndigo, fontWeight: "700" as const },
  link: { color: colors.accentIndigo, textDecorationLine: "underline" as const },
  strong: { fontWeight: "700" as const, color: colors.primaryText },
  blockquote: {
    backgroundColor: colors.accentIndigoSoft,
    borderLeftColor: colors.accentIndigo,
    borderLeftWidth: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  table: { borderColor: colors.borderLight },
  th: { fontWeight: "700" as const, padding: 6 },
  td: { padding: 6 },
};

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 8,
  },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 16, fontWeight: "800", color: colors.primaryText, flex: 1, textAlign: "center", marginHorizontal: 8 },
  scroll: { padding: 16, paddingBottom: 48 },
  title: { fontSize: 24, fontWeight: "900", color: colors.primaryText, letterSpacing: -0.5 },
  description: { color: colors.mutedText, marginTop: 8, lineHeight: 22, fontSize: 14 },
  attributionBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.accentIndigoSoft,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 16,
  },
  attributionText: { color: colors.accentIndigo, fontSize: 12, flex: 1, lineHeight: 18 },
  openGovBtn: {
    backgroundColor: colors.primaryCta,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 12,
  },
  openGovBtnText: { color: "#FFFFFF", fontWeight: "700" },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionTitle: { fontSize: 16, fontWeight: "800", color: colors.primaryText, flex: 1, marginRight: 8 },
  sectionToggle: { fontSize: 22, color: colors.accentIndigo, fontWeight: "800" },
  updatedAt: { color: colors.mutedText, fontSize: 12, textAlign: "center", marginTop: 16 },
});
