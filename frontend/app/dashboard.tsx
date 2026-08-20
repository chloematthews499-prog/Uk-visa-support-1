/**
 * Dashboard — Main app screen with Visa Countdown carousel + tabs.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AlertCircle,
  AlertTriangle,
  Award,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  CircleAlert,
  CirclePlus,
  Flag,
  Info,
  Plane,
  Plus,
  Settings,
  Sparkles,
  Trash2,
  TrendingUp,
  UserPlus,
  Users,
} from "lucide-react-native";

import { useAuth } from "@/src/context/AuthContext";
import { colors } from "@/src/lib/theme";
import { api, AbsenceStats, EligibilityStats, ImmigrationSummary, Reminder, TimelineEvent, Trip, Visa, visaTypeLabel } from "@/src/lib/api";
import { downloadCsvExport } from "@/src/lib/csvDownload";
import { downloadPdfReport } from "@/src/lib/pdfDownload";
import { Card, ChipRow, ProgressBar, StatusPill } from "@/src/components/UI";
import { LegalFooter } from "@/src/components/LegalFooter";
import { formatLongDate, formatShortDate } from "@/src/lib/dates";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "immigration", label: "Immigration" },
  { key: "absence", label: "Absence" },
  { key: "timeline", label: "Timeline" },
  { key: "documents", label: "Documents" },
  { key: "reminders", label: "Reminders" },
  { key: "learn", label: "Learn" },
];

// Map app visa types to gov.uk slugs (kept in sync with backend INFO_CATALOG)
const VISA_TYPE_TO_SLUG: Record<string, string> = {
  skilled_worker: "skilled-worker-visa",
  spouse: "uk-family-visa",
  graduate: "graduate-visa",
  global_talent: "global-talent",
  student: "student-visa",
};

const { width: screenWidth } = Dimensions.get("window");

export default function Dashboard() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, signOut, refresh } = useAuth();

  const [visas, setVisas] = useState<Visa[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [absence, setAbsence] = useState<AbsenceStats | null>(null);
  const [eligibility, setEligibility] = useState<EligibilityStats | null>(null);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [docs, setDocs] = useState<{ id: string; name: string; doc_type: string; created_at: string }[]>([]);
  const [summary, setSummary] = useState<ImmigrationSummary | null>(null);
  const [tab, setTab] = useState("overview");
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeVisaIdx, setActiveVisaIdx] = useState(0);

  const loadAll = useCallback(async () => {
    try {
      const [v, t, a, e, tl, rem, d, s] = await Promise.all([
        api.listVisas(),
        api.listTrips(),
        api.absence(),
        api.eligibility(),
        api.timeline(),
        api.reminders(),
        api.listDocs(),
        api.immigrationSummary().catch(() => null),
      ]);
      setVisas(v);
      setTrips(t);
      setAbsence(a);
      setEligibility(e);
      setTimeline(tl.events);
      setReminders(rem.reminders);
      setDocs(d.map((x) => ({ id: x.id, name: x.name, doc_type: x.doc_type, created_at: x.created_at })));
      setSummary(s);
    } catch (err) {
      console.warn("dashboard load failed", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadAll();
    }, [loadAll]),
  );

  useEffect(() => {
    refresh();
  }, [refresh]);

  const onRefresh = () => {
    setRefreshing(true);
    loadAll();
  };

  const handleAddVisa = () => router.push("/add-visa");
  const handleAddTrip = () => router.push("/add-trip");

  const onDeleteVisa = ({ id, label }: { id: string; label: string }) => {
    if (Platform.OS === "web") {
      const ok = typeof window !== "undefined" && window.confirm(`Delete "${label}"? This cannot be undone.`);
      if (!ok) return;
      api
        .deleteVisa(id)
        .then(() => loadAll())
        .catch((e) => console.warn("delete visa failed", e));
      return;
    }
    Alert.alert(
      "Delete visa?",
      `This will remove "${label}" from your account. This cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await api.deleteVisa(id);
              await loadAll();
            } catch (e) {
              console.warn("delete visa failed", e);
            }
          },
        },
      ],
    );
  };

  const onDeleteTrip = (trip: Trip) => {
    const label = `${trip.country} (${formatShortDate(trip.departure_date)})`;
    const doDelete = async () => {
      try {
        await api.deleteTrip(trip.id);
        await loadAll();
      } catch (e) {
        console.warn("delete trip failed", e);
      }
    };
    if (Platform.OS === "web") {
      const ok = typeof window !== "undefined" && window.confirm(`Delete trip to ${label}?`);
      if (ok) doDelete();
      return;
    }
    Alert.alert(
      "Delete trip?",
      `Remove trip to ${label} from your travel history?`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: doDelete },
      ],
    );
  };

  const renderVisaCard = ({ item }: { item: Visa }) => <VisaCountdownCard visa={item} />;

  return (
    <LinearGradient colors={[colors.bgStart, colors.bgEnd]} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <ScrollView
          contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accentIndigo} />}
          stickyHeaderIndices={[2]}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.helloText}>Hello{user?.name ? `, ${user.name.split(" ")[0]}` : ""}</Text>
              <Text style={styles.headerTitle} testID="dashboard-title">
                Your Dashboard
              </Text>
            </View>
            <TouchableOpacity
              activeOpacity={0.8}
              style={styles.settingsBtn}
              onPress={() => router.push("/settings")}
              testID="dashboard-settings-button"
            >
              <Settings size={20} color={colors.primaryText} />
            </TouchableOpacity>
          </View>

          {/* Visa carousel */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Visa Countdown</Text>
              <TouchableOpacity onPress={handleAddVisa} style={styles.addBtn} testID="dashboard-add-visa-button">
                <Plus size={16} color="#FFFFFF" />
                <Text style={styles.addBtnText}>Add Visa</Text>
              </TouchableOpacity>
            </View>
            {loading ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator color={colors.accentIndigo} />
              </View>
            ) : visas.length === 0 ? (
              <EmptyVisaCard onPress={handleAddVisa} />
            ) : (
              <>
                <FlatList
                  data={visas}
                  keyExtractor={(v) => v.id}
                  renderItem={renderVisaCard}
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  onMomentumScrollEnd={(e) => {
                    const idx = Math.round(e.nativeEvent.contentOffset.x / (screenWidth - 32));
                    setActiveVisaIdx(idx);
                  }}
                  snapToInterval={screenWidth - 32}
                  decelerationRate="fast"
                  testID="visa-carousel"
                />
                {visas.length > 1 && (
                  <View style={styles.dotsRow}>
                    {visas.map((v, i) => (
                      <View
                        key={v.id}
                        style={[styles.dot, i === activeVisaIdx ? styles.dotActive : null]}
                      />
                    ))}
                  </View>
                )}
              </>
            )}
          </View>

          {/* Sticky tab bar */}
          <View style={styles.tabBarWrap}>
            <LinearGradient colors={[colors.bgStart, colors.bgEnd]} style={styles.tabBarBg}>
              <ChipRow items={TABS} active={tab} onChange={setTab} testIDPrefix="tab" />
            </LinearGradient>
          </View>

          {/* Tab content */}
          <View style={styles.tabContent}>
            {tab === "overview" && (
              <OverviewTab
                visas={visas}
                trips={trips}
                eligibility={eligibility}
                onAddTrip={handleAddTrip}
                onUpgrade={() => router.push("/upgrade")}
                user={user}
              />
            )}
            {tab === "immigration" && (
              <ImmigrationTab
                summary={summary}
                user={user}
                onAddVisa={(person) => router.push({ pathname: "/add-visa", params: { person } })}
                onUpgrade={() => router.push("/upgrade")}
                onDeleteVisa={onDeleteVisa}
              />
            )}
            {tab === "absence" && (
              <AbsenceTab absence={absence} trips={trips} onAddTrip={handleAddTrip} onUpgrade={() => router.push("/upgrade")} user={user} onDeleteTrip={onDeleteTrip} />
            )}
            {tab === "timeline" && <TimelineTab events={timeline} />}
            {tab === "documents" && <DocumentsTab docs={docs} onAdd={() => router.push("/add-document")} onDelete={async (id) => {
              await api.deleteDoc(id);
              loadAll();
            }} />}
            {tab === "reminders" && <RemindersTab reminders={reminders} />}
            {tab === "learn" && <LearnTab onOpen={() => router.push("/learn")} />}
          </View>
          <LegalFooter />
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

// ----------------- Visa Countdown Card -----------------
function VisaCountdownCard({ visa }: { visa: Visa }) {
  const router = useRouter();
  const today = new Date();
  const expiry = new Date(visa.expiry_date);
  const start = new Date(visa.start_date);
  const daysRemaining = Math.ceil((expiry.getTime() - today.getTime()) / 86400000);
  const totalDays = Math.ceil((expiry.getTime() - start.getTime()) / 86400000);
  const elapsed = Math.ceil((today.getTime() - start.getTime()) / 86400000);
  const progress = totalDays > 0 ? Math.max(0, Math.min(1, elapsed / totalDays)) : 0;
  const renewalOpens = new Date(expiry);
  renewalOpens.setDate(renewalOpens.getDate() - 90);
  const renewalOpen = today >= renewalOpens;
  const renewalDays = Math.ceil((renewalOpens.getTime() - today.getTime()) / 86400000);

  const isExpired = daysRemaining < 0;
  let banner: { variant: "low" | "high" | "urgent"; title: string; sub: string };
  if (isExpired) {
    banner = { variant: "urgent", title: "URGENT - Visa Expired", sub: "Contact an immigration advisor immediately" };
  } else if (daysRemaining < 30) {
    banner = { variant: "urgent", title: "Critical - Renew Now", sub: `Only ${daysRemaining} days remaining` };
  } else if (renewalOpen) {
    banner = { variant: "high", title: "Renewal Window Open", sub: "You can apply to renew your visa" };
  } else {
    banner = { variant: "low", title: "Low Risk - No Action Needed", sub: "You are currently compliant" };
  }

  return (
    <View style={[carouselStyles.cardWrap, { width: screenWidth - 32 }]}>
      <Card testID={`visa-card-${visa.id}`}>
        <View style={carouselStyles.topRow}>
          <View style={{ flex: 1 }}>
            <Text style={carouselStyles.cardTitle}>Visa Countdown</Text>
            <Text style={carouselStyles.cardSubtitle}>{visaTypeLabel(visa.visa_type, visa.visa_name)}</Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <StatusPill
              label={isExpired ? "Expired" : visa.is_active ? "Active" : "Inactive"}
              variant={isExpired ? "open" : "active"}
              testID="visa-status-pill"
            />
            {VISA_TYPE_TO_SLUG[visa.visa_type] && (
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: "/info/[slug]",
                    params: { slug: VISA_TYPE_TO_SLUG[visa.visa_type], title: visaTypeLabel(visa.visa_type, visa.visa_name) },
                  })
                }
                style={carouselStyles.infoBtn}
                testID={`visa-info-button-${visa.id}`}
              >
                <Info size={18} color={colors.accentIndigo} />
              </Pressable>
            )}
          </View>
        </View>

        <View
          style={[
            carouselStyles.banner,
            banner.variant === "urgent" && { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder },
            banner.variant === "high" && { backgroundColor: "rgba(245, 158, 11, 0.1)", borderColor: "rgba(245, 158, 11, 0.4)" },
            banner.variant === "low" && { backgroundColor: colors.successBg, borderColor: colors.successBorder },
          ]}
        >
          {banner.variant === "urgent" ? (
            <AlertTriangle size={22} color={colors.dangerRed} />
          ) : banner.variant === "high" ? (
            <AlertCircle size={22} color="#B45309" />
          ) : (
            <CheckCircle2 size={22} color={colors.successGreenDark} />
          )}
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text
              style={[
                carouselStyles.bannerTitle,
                banner.variant === "urgent" && { color: colors.dangerRed },
                banner.variant === "high" && { color: "#B45309" },
                banner.variant === "low" && { color: colors.successGreenDark },
              ]}
            >
              {banner.title}
            </Text>
            <Text style={carouselStyles.bannerSub}>{banner.sub}</Text>
          </View>
        </View>

        {!isExpired && (
          <>
            <View style={carouselStyles.progressLabel}>
              <Text style={carouselStyles.progressTitle}>Visa Progress</Text>
              <Text style={carouselStyles.progressPercent}>{Math.round(progress * 100)}%</Text>
            </View>
            <ProgressBar value={progress} testID="visa-progress" />
            <Text style={carouselStyles.progressFoot}>{Math.max(0, daysRemaining)} days remaining</Text>
          </>
        )}

        <View style={carouselStyles.metricsRow}>
          <View style={carouselStyles.metricBlock}>
            <View style={carouselStyles.metricHeader}>
              <Calendar size={16} color={colors.mutedText} />
              <Text style={carouselStyles.metricLabel}>Expires on</Text>
            </View>
            <Text style={carouselStyles.metricValue}>{formatLongDate(visa.expiry_date)}</Text>
          </View>
        </View>

        <View style={carouselStyles.divider} />

        <View style={carouselStyles.metricsRow}>
          <View style={carouselStyles.metricBlock}>
            <View style={carouselStyles.metricHeader}>
              <Clock size={16} color={colors.mutedText} />
              <Text style={carouselStyles.metricLabel}>Days remaining</Text>
            </View>
            <Text style={[carouselStyles.bigMetric, isExpired && { color: colors.dangerRed }]} testID="visa-days-remaining">
              {Math.max(0, daysRemaining)}
            </Text>
          </View>
        </View>

        <View style={carouselStyles.divider} />

        <View style={carouselStyles.renewalRow}>
          <CircleAlert size={20} color={colors.accentIndigo} />
          <View style={{ marginLeft: 10, flex: 1 }}>
            <Text style={carouselStyles.renewalLabel}>
              {renewalOpen ? "You can now apply for visa renewal" : "Renewal window opens in"}
            </Text>
            {!renewalOpen && <Text style={carouselStyles.renewalDays}>{Math.max(0, renewalDays)} days</Text>}
          </View>
        </View>
      </Card>
    </View>
  );
}

function EmptyVisaCard({ onPress }: { onPress: () => void }) {
  return (
    <View style={{ paddingHorizontal: 16 }}>
      <Card testID="visa-empty-card">
        <View style={{ alignItems: "center", paddingVertical: 24 }}>
          <Plane size={36} color={colors.accentIndigo} />
          <Text style={{ fontSize: 18, fontWeight: "700", color: colors.primaryText, marginTop: 12 }}>
            Add your first visa
          </Text>
          <Text style={{ color: colors.mutedText, marginTop: 4, marginBottom: 16, textAlign: "center" }}>
            Track your expiry, renewal window, ILR & citizenship countdowns
          </Text>
          <TouchableOpacity onPress={onPress} style={styles.bigCta} testID="visa-empty-add-button">
            <Plus size={18} color="#FFFFFF" />
            <Text style={{ color: "#FFFFFF", fontWeight: "700", marginLeft: 8 }}>Add Visa</Text>
          </TouchableOpacity>
        </View>
      </Card>
    </View>
  );
}

// ----------------- Tabs -----------------
function OverviewTab({
  visas,
  trips,
  eligibility,
  onAddTrip,
  onUpgrade,
  user,
}: {
  visas: Visa[];
  trips: Trip[];
  eligibility: EligibilityStats | null;
  onAddTrip: () => void;
  onUpgrade: () => void;
  user: { is_premium: boolean } | null;
}) {
  return (
    <View style={{ gap: 16 }}>
      <Card testID="next-action-card">
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 }}>
          <Sparkles size={20} color={colors.accentIndigo} />
          <Text style={{ fontSize: 18, fontWeight: "800", color: colors.primaryText }}>What You Need To Do Next</Text>
        </View>

        {visas.length === 0 ? (
          <NextActionItem icon={<Plane size={22} color={colors.accentIndigo} />} title="Add Your First Visa" body="Start by adding your current UK visa details" ctaLabel="Add Visa" onPress={() => onAddTrip()} />
        ) : trips.length === 0 ? (
          <NextActionItem icon={<Plane size={22} color={colors.accentIndigo} />} title="Log Your Travel History" body="Track absences for ILR and citizenship eligibility" ctaLabel="Add Trip" onPress={onAddTrip} />
        ) : (
          <NextActionItem icon={<Award size={22} color={colors.accentIndigo} />} title="You're on track!" body="Your records are up to date. Keep logging trips as you travel." ctaLabel="Add Trip" onPress={onAddTrip} />
        )}
      </Card>

      {eligibility?.has_visa && eligibility.ilr_eligible_date && (
        <Card testID="eligibility-summary-card">
          <Text style={{ fontSize: 18, fontWeight: "800", color: colors.primaryText, marginBottom: 4 }}>
            Eligibility Milestones
          </Text>
          <Text style={{ color: colors.mutedText, marginBottom: 16 }}>Estimated dates based on your visa</Text>
          <EligibilityRow icon={<Award size={20} color={colors.accentIndigo} />} label="ILR Eligible" date={eligibility.ilr_eligible_date!} daysRemaining={eligibility.ilr_days_remaining!} />
          {eligibility.citizenship_eligible_date && (
            <>
              <View style={{ height: 12 }} />
              <EligibilityRow icon={<Flag size={20} color={colors.accentIndigo} />} label="Citizenship Eligible" date={eligibility.citizenship_eligible_date} daysRemaining={eligibility.citizenship_days_remaining!} />
            </>
          )}
        </Card>
      )}

      <Card testID="travel-history-card">
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <View>
            <Text style={{ fontSize: 18, fontWeight: "800", color: colors.primaryText }}>Travel History</Text>
            <Text style={{ color: colors.mutedText, marginTop: 2 }}>Track your UK absences</Text>
          </View>
          <TouchableOpacity onPress={onAddTrip} style={styles.addBtn} testID="overview-add-trip-button">
            <Plus size={16} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Add Trip</Text>
          </TouchableOpacity>
        </View>
        {trips.length === 0 ? (
          <View style={{ alignItems: "center", paddingVertical: 24 }}>
            <Plane size={44} color="#CBD5E1" />
            <Text style={{ color: colors.primaryText, fontSize: 16, fontWeight: "600", marginTop: 8 }}>
              No travel history recorded yet
            </Text>
            <Text style={{ color: colors.mutedText, marginTop: 4, textAlign: "center" }}>
              Tap &quot;Add Trip&quot; to start tracking your UK absences
            </Text>
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            {trips.slice(0, 3).map((t) => (
              <TripRow key={t.id} trip={t} />
            ))}
            {trips.length > 3 && <Text style={{ color: colors.mutedText, textAlign: "center" }}>+{trips.length - 3} more trips</Text>}
          </View>
        )}
      </Card>

      {!user?.is_premium && (
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accentIndigoSoft, alignItems: "center", justifyContent: "center" }}>
              <Sparkles size={20} color={colors.accentIndigo} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: "800", color: colors.primaryText, fontSize: 16 }}>Upgrade to Premium</Text>
              <Text style={{ color: colors.mutedText, marginTop: 2 }}>Year-by-year analytics, unlimited trips & CSV exports</Text>
            </View>
            <TouchableOpacity onPress={onUpgrade} style={styles.upgradePill} testID="overview-upgrade-button">
              <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>Upgrade</Text>
            </TouchableOpacity>
          </View>
        </Card>
      )}
    </View>
  );
}

function NextActionItem({ icon, title, body, ctaLabel, onPress }: { icon: React.ReactNode; title: string; body: string; ctaLabel: string; onPress: () => void }) {
  return (
    <View style={styles.nextActionBox}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
        {icon}
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: "800", color: colors.primaryText, fontSize: 16 }}>{title}</Text>
          <Text style={{ color: colors.mutedText, marginTop: 4 }}>{body}</Text>
        </View>
      </View>
      <TouchableOpacity style={styles.nextActionCta} onPress={onPress} testID="next-action-cta-button">
        <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>{ctaLabel}</Text>
        <Plus size={16} color="#FFFFFF" />
      </TouchableOpacity>
    </View>
  );
}

function EligibilityRow({ icon, label, date, daysRemaining }: { icon: React.ReactNode; label: string; date: string; daysRemaining: number }) {
  const isPast = daysRemaining <= 0;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.accentIndigoSoft, alignItems: "center", justifyContent: "center" }}>
        {icon}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.primaryText, fontWeight: "700" }}>{label}</Text>
        <Text style={{ color: colors.mutedText, marginTop: 2 }}>{formatLongDate(date)}</Text>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Text style={{ color: isPast ? colors.successGreenDark : colors.accentIndigo, fontWeight: "800", fontSize: 18 }}>
          {isPast ? "Eligible" : `${daysRemaining}d`}
        </Text>
      </View>
    </View>
  );
}

function TripRow({ trip, onDelete }: { trip: Trip; onDelete?: (t: Trip) => void }) {
  return (
    <View style={tripStyles.row} testID={`trip-row-${trip.id}`}>
      <View style={tripStyles.iconBox}>
        <Plane size={18} color={colors.accentIndigo} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={tripStyles.country}>{trip.country}</Text>
        <Text style={tripStyles.dateRange}>
          {formatShortDate(trip.departure_date)} → {trip.return_date ? formatShortDate(trip.return_date) : "Still away"}
        </Text>
      </View>
      <Text style={tripStyles.days}>{trip.days_absent}d</Text>
      {onDelete && (
        <TouchableOpacity
          onPress={() => onDelete(trip)}
          style={tripStyles.deleteBtn}
          hitSlop={8}
          testID={`trip-delete-${trip.id}`}
        >
          <Trash2 size={16} color={colors.dangerRed} />
        </TouchableOpacity>
      )}
    </View>
  );
}

function ImmigrationTab({
  summary,
  user,
  onAddVisa,
  onUpgrade,
  onDeleteVisa,
}: {
  summary: ImmigrationSummary | null;
  user: { is_premium: boolean } | null;
  onAddVisa: (person: string) => void;
  onUpgrade: () => void;
  onDeleteVisa: (visa: { id: string; label: string }) => void;
}) {
  const [showAddPersonPicker, setShowAddPersonPicker] = useState(false);

  if (!summary) {
    return <ActivityIndicator color={colors.accentIndigo} />;
  }
  const isPremium = !!user?.is_premium;
  const canAddVisa = summary.plan?.can_add_visa ?? isPremium;
  const statusColor = summary.status.key === "on_track" ? colors.successGreen : summary.status.key === "warn" ? colors.warningAmber : summary.status.key === "attention" ? colors.dangerRed : colors.mutedText;

  const totalVisas = summary.groups.reduce((n, g) => n + g.visas.length, 0);
  const extraPeople = summary.groups.filter((g) => g.person !== "Me" && g.visas.length > 0).length;

  const handleAddVisaPress = (person: string) => {
    if (!canAddVisa) {
      onUpgrade();
      return;
    }
    onAddVisa(person);
  };

  return (
    <View style={{ gap: 16 }}>
      {/* Status headline */}
      <Card testID="immigration-status-card">
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={[immStyles.statusDot, { backgroundColor: statusColor }]} />
          <Text style={{ fontSize: 20, fontWeight: "800", color: colors.primaryText }}>{summary.status.label}</Text>
        </View>
        <Text style={{ color: colors.mutedText, marginTop: 6, lineHeight: 20 }}>{summary.status.next_action}</Text>
      </Card>

      {/* Family groups */}
      {summary.groups.map((group) => (
        <Card key={group.person} testID={`immigration-group-${group.person}`}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Users size={18} color={colors.accentIndigo} />
              <Text style={{ fontSize: 17, fontWeight: "800", color: colors.primaryText }}>{group.person}</Text>
            </View>
            <TouchableOpacity
              onPress={() => handleAddVisaPress(group.person)}
              style={[styles.addBtnGhost, !canAddVisa && immStyles.addBtnGhostLocked]}
              testID={`immigration-add-visa-${group.person}`}
            >
              <Text style={[styles.addBtnGhostText, !canAddVisa && { color: colors.mutedText }]}>
                {canAddVisa ? "+ Add visa" : "🔒 Add visa"}
              </Text>
            </TouchableOpacity>
          </View>
          {group.visas.length === 0 ? (
            <Text style={{ color: colors.mutedText, textAlign: "center", paddingVertical: 12 }}>
              No visas yet. Tap +Add visa above.
            </Text>
          ) : (
            <View style={{ gap: 10 }}>
              {group.visas.map((v) => (
                <View key={v.id} style={immStyles.visaRow}>
                  <View style={[immStyles.stateChip, v.status.is_expired ? immStyles.stateExpired : v.is_active ? immStyles.stateActive : immStyles.statePrev]}>
                    <Text style={immStyles.stateChipText}>
                      {v.status.is_expired ? "Expired" : v.is_active ? "Active" : "Previous"}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: "700", color: colors.primaryText, fontSize: 15 }}>
                      {v.visa_name || visaTypeLabel(v.visa_type)}
                    </Text>
                    <Text style={{ color: colors.mutedText, fontSize: 12, marginTop: 2 }}>
                      {v.status.is_expired
                        ? `Expired ${formatShortDate(v.expiry_date)}`
                        : v.is_active
                        ? `Expires ${formatShortDate(v.expiry_date)} · ${v.status.days_remaining} days left`
                        : `Ended ${formatShortDate(v.expiry_date)}`}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => onDeleteVisa({ id: v.id, label: v.visa_name || visaTypeLabel(v.visa_type) })}
                    style={immStyles.deleteBtn}
                    hitSlop={8}
                    testID={`immigration-delete-visa-${v.id}`}
                  >
                    <Trash2 size={16} color={colors.dangerRed} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}
        </Card>
      ))}

      {/* Plan status / add family member */}
      {isPremium ? (
        <Card testID="immigration-add-family-card">
          {!showAddPersonPicker ? (
            <TouchableOpacity onPress={() => setShowAddPersonPicker(true)} style={immStyles.addFamilyBtn} testID="immigration-add-family">
              <UserPlus size={18} color={colors.accentIndigo} />
              <Text style={{ color: colors.accentIndigo, fontWeight: "700", fontSize: 15 }}>Add family member</Text>
            </TouchableOpacity>
          ) : (
            <View>
              <Text style={{ fontWeight: "700", color: colors.primaryText, marginBottom: 10 }}>Add a visa for…</Text>
              <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                {["Partner", "Child"].map((p) => (
                  <TouchableOpacity
                    key={p}
                    onPress={() => {
                      setShowAddPersonPicker(false);
                      onAddVisa(p);
                    }}
                    style={immStyles.familyChoice}
                    testID={`immigration-add-family-${p}`}
                  >
                    <Text style={{ color: colors.primaryText, fontWeight: "600" }}>{p}</Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity onPress={() => setShowAddPersonPicker(false)} style={immStyles.familyChoice}>
                  <Text style={{ color: colors.mutedText, fontWeight: "600" }}>Cancel</Text>
                </TouchableOpacity>
              </View>
              <Text style={{ color: colors.mutedText, fontSize: 12, marginTop: 10 }}>
                Or tap “Custom” on the next screen to enter a specific name.
              </Text>
            </View>
          )}
          <Text style={{ color: colors.mutedText, fontSize: 12, marginTop: 12, textAlign: "center" }}>
            {totalVisas} visa{totalVisas === 1 ? "" : "s"} · {extraPeople} extra {extraPeople === 1 ? "person" : "people"} tracked
          </Text>
        </Card>
      ) : (
        <LockedCard
          title="Family immigration tracking"
          body="Track multiple visas and family members in one account. Manage everyone's expiry dates and milestones from a single dashboard."
          onUpgrade={onUpgrade}
        />
      )}
    </View>
  );
}

function LockedCard({ title, body, onUpgrade }: { title: string; body: string; onUpgrade: () => void }) {
  return (
    <Card testID={`locked-${title.replace(/\s+/g, "-").toLowerCase()}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 }}>
        <View style={immStyles.lockIcon}>
          <Sparkles size={16} color={colors.accentIndigo} />
        </View>
        <Text style={{ fontWeight: "800", color: colors.primaryText, fontSize: 15 }}>🔒 {title}</Text>
      </View>
      <Text style={{ color: colors.mutedText, fontSize: 13, lineHeight: 19, marginBottom: 12 }}>{body}</Text>
      <TouchableOpacity onPress={onUpgrade} style={immStyles.upgradeBtn} testID="locked-upgrade-btn">
        <Text style={{ color: "#FFFFFF", fontWeight: "800" }}>Unlock with Premium</Text>
      </TouchableOpacity>
    </Card>
  );
}

const immStyles = StyleSheet.create({
  statusDot: { width: 12, height: 12, borderRadius: 6 },
  visaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: colors.inputBg,
    borderRadius: 12,
  },
  deleteBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.dangerBg,
    alignItems: "center",
    justifyContent: "center",
  },
  addBtnGhostLocked: {
    backgroundColor: colors.inputBg,
    opacity: 0.9,
  },
  stateChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  stateChipText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
  stateActive: { backgroundColor: colors.successGreen },
  stateExpired: { backgroundColor: colors.dangerRed },
  statePrev: { backgroundColor: colors.mutedText },
  addFamilyBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.accentIndigoSoft,
    backgroundColor: colors.accentIndigoSoft,
  },
  familyChoice: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  lockIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.accentIndigoSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  upgradeBtn: {
    backgroundColor: colors.accentIndigo,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
  },
});

function AbsenceTab({
  absence,
  trips,
  onAddTrip,
  onUpgrade,
  user,
  onDeleteTrip,
}: {
  absence: AbsenceStats | null;
  trips: Trip[];
  onAddTrip: () => void;
  onUpgrade: () => void;
  user: { is_premium: boolean } | null;
  onDeleteTrip: (trip: Trip) => void;
}) {
  const router = useRouter();
  if (!absence) {
    return <ActivityIndicator color={colors.accentIndigo} />;
  }
  return (
    <View style={{ gap: 16 }}>
      <Card testID="absence-tracker-card">
        <Text style={{ fontSize: 20, fontWeight: "800", color: colors.primaryText }}>UK Absence Tracker</Text>
        <Text style={{ color: colors.mutedText, marginTop: 4 }}>Quick overview of your absence statistics</Text>

        <View style={absenceStyles.advisoryBox}>
          <AlertTriangle size={18} color={colors.accentIndigo} />
          <Text style={{ flex: 1, marginLeft: 10, color: colors.accentIndigo, fontWeight: "500" }}>
            These calculations are estimates. Not legal advice.
          </Text>
        </View>

        <AbsenceMetric
          title="ILR Eligibility"
          rule="Max 180 days in any rolling 12-month window"
          used={absence.ilr.used}
          remaining={absence.ilr.remaining}
          max={absence.ilr.max_per_year}
          onTrack={absence.ilr.on_track}
          unit="Worst 12-month window"
        />
        {absence.worst_rolling_window?.end && absence.max_rolling_12_months_days > 0 && (
          <Text style={absenceStyles.windowHint} testID="absence-worst-window-hint">
            {absence.worst_rolling_window.days === absence.last_12_months_days
              ? `Peak includes the last 12 months (ending ${absence.worst_rolling_window.end}).`
              : `Peak window: ${absence.worst_rolling_window.start} → ${absence.worst_rolling_window.end}. Last 12 months: ${absence.last_12_months_days} days.`}
          </Text>
        )}
        <View style={{ height: 16 }} />
        <AbsenceMetric
          title="Citizenship Eligibility"
          rule="Max 90 days in last 12 months"
          used={absence.citizenship.used_12_months}
          remaining={absence.citizenship.remaining_12_months}
          max={absence.citizenship.max_12_months}
          onTrack={absence.citizenship.on_track}
          unit="Last 12 months"
        />

        {!user?.is_premium && (
          <>
            <View style={{ height: 1, backgroundColor: colors.borderLight, marginTop: 16, marginBottom: 12 }} />
            <Pressable onPress={onUpgrade} testID="absence-upgrade-link">
              <Text style={{ color: colors.accentIndigo, textAlign: "center", fontWeight: "600" }}>
                Upgrade to Premium for detailed year-by-year analytics
              </Text>
            </Pressable>
          </>
        )}
      </Card>

      <Card testID="data-exports-card">
        <Text style={{ fontSize: 18, fontWeight: "800", color: colors.primaryText }}>Export & Backup</Text>
        <Text style={{ color: colors.mutedText, marginTop: 4, marginBottom: 12 }}>Save your immigration record for your files.</Text>
        <ExportPdfButton isPremium={!!user?.is_premium} onUpgrade={onUpgrade} />
        <View style={{ height: 10 }} />
        <ExportCsvButton isPremium={!!user?.is_premium} onUpgrade={onUpgrade} />
      </Card>

      <Card testID="absence-trip-list">
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <Text style={{ fontSize: 18, fontWeight: "800", color: colors.primaryText }}>All Trips</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TouchableOpacity
              onPress={() => router.push("/add-planned-trip")}
              style={styles.addBtnGhost}
              testID="absence-planned-trip-button"
            >
              <Text style={styles.addBtnGhostText}>+ Planned trip</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={onAddTrip} style={styles.addBtn} testID="absence-add-trip-button">
              <Plus size={16} color="#FFFFFF" />
              <Text style={styles.addBtnText}>Add Trip</Text>
            </TouchableOpacity>
          </View>
        </View>
        {trips.length === 0 ? (
          <Text style={{ color: colors.mutedText, textAlign: "center", paddingVertical: 16 }}>
            No trips yet. Add your first trip to track absences.
          </Text>
        ) : (
          <View style={{ gap: 12 }}>
            {trips.map((t) => (
              <TripRow key={t.id} trip={t} onDelete={onDeleteTrip} />
            ))}
          </View>
        )}
      </Card>
    </View>
  );
}

function AbsenceMetric({
  title,
  rule,
  used,
  remaining,
  max,
  onTrack,
  unit,
}: {
  title: string;
  rule: string;
  used: number;
  remaining: number;
  max: number;
  onTrack: boolean;
  unit: string;
}) {
  const progress = max > 0 ? Math.min(1, used / max) : 0;
  return (
    <View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={{ fontSize: 17, fontWeight: "800", color: colors.primaryText }}>{title}</Text>
          {onTrack ? <CheckCircle2 size={18} color={colors.successGreen} /> : <AlertCircle size={18} color={colors.dangerRed} />}
        </View>
        <StatusPill label={onTrack ? "On Track" : "At Risk"} variant={onTrack ? "active" : "urgent"} />
      </View>
      <Text style={{ color: colors.mutedText, marginTop: 4, marginBottom: 12 }}>{rule}</Text>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}>
        <Text style={{ color: colors.primaryText, fontWeight: "600" }}>{unit}: {used} days</Text>
        <Text style={{ color: colors.mutedText }}>{remaining} days remaining</Text>
      </View>
      <ProgressBar value={progress} color={onTrack ? colors.accentIndigo : colors.dangerRed} />
    </View>
  );
}

function TimelineTab({ events }: { events: TimelineEvent[] }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  if (events.length === 0) {
    return (
      <Card>
        <Text style={{ textAlign: "center", color: colors.mutedText, paddingVertical: 24 }}>
          Add a visa to see your immigration timeline.
        </Text>
      </Card>
    );
  }

  // Split completed / upcoming
  const completed = events.filter((e) => e.completed);
  const upcoming = events.filter((e) => !e.completed);

  const renderEvent = (e: TimelineEvent, idx: number, list: TimelineEvent[], showRail: boolean) => {
    const isLast = idx === list.length - 1;
    const isExpanded = expanded === e.id;
    const dotColor = e.completed
      ? colors.successGreen
      : e.next_up
      ? colors.warningAmber
      : colors.accentIndigo;
    return (
      <View key={e.id} testID={`timeline-event-${e.id}`}>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <View style={{ alignItems: "center", width: 32 }}>
            <View
              style={[
                tlStyles.dot,
                { backgroundColor: dotColor },
                e.next_up && tlStyles.dotPulse,
              ]}
            >
              {e.completed ? (
                <CheckCircle2 size={16} color="#FFFFFF" />
              ) : e.next_up ? (
                <TrendingUp size={14} color="#FFFFFF" />
              ) : (
                timelineIcon(e.icon, "#FFFFFF")
              )}
            </View>
            {!isLast && showRail && (
              <View
                style={[
                  tlStyles.rail,
                  { backgroundColor: e.completed ? colors.successGreen : colors.borderLight },
                ]}
              />
            )}
          </View>
          <TouchableOpacity
            style={{ flex: 1, paddingBottom: 16 }}
            onPress={() => setExpanded(isExpanded ? null : e.id)}
            testID={`timeline-toggle-${e.id}`}
            activeOpacity={0.7}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              {e.next_up && (
                <View style={tlStyles.nextChip}>
                  <Text style={tlStyles.nextChipText}>NEXT UP</Text>
                </View>
              )}
              <Text style={tlStyles.title} numberOfLines={2}>{e.title}</Text>
            </View>
            <Text style={tlStyles.date}>
              {formatLongDate(e.date)}
              {e.person && e.person !== "Me" ? ` · ${e.person}` : ""}
            </Text>
            {isExpanded && e.description && (
              <Text style={tlStyles.description}>{e.description}</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={{ gap: 16 }}>
      <Card testID="timeline-card">
        <Text style={tlStyles.heading}>Your immigration journey</Text>
        <Text style={tlStyles.subheading}>Tap any milestone to learn more about it.</Text>

        {upcoming.length > 0 && (
          <View style={{ marginTop: 16 }}>
            <Text style={tlStyles.sectionHeading}>Upcoming</Text>
            <View>
              {upcoming.map((e, i) => renderEvent(e, i, upcoming, true))}
            </View>
          </View>
        )}

        {completed.length > 0 && (
          <View style={{ marginTop: upcoming.length > 0 ? 8 : 16 }}>
            <Text style={tlStyles.sectionHeading}>Completed</Text>
            <View>
              {completed.map((e, i) => renderEvent(e, i, completed, true))}
            </View>
          </View>
        )}

        <View style={tlStyles.legendRow}>
          <LegendDot color={colors.warningAmber} label="Next up" />
          <LegendDot color={colors.accentIndigo} label="Upcoming" />
          <LegendDot color={colors.successGreen} label="Completed" />
        </View>
      </Card>
    </View>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
      <Text style={{ color: colors.mutedText, fontSize: 11 }}>{label}</Text>
    </View>
  );
}

function timelineIcon(name: string, color: string = colors.accentIndigo) {
  if (name === "calendar") return <Calendar size={14} color={color} />;
  if (name === "award") return <Award size={14} color={color} />;
  if (name === "flag") return <Flag size={14} color={color} />;
  return <AlertCircle size={14} color={color} />;
}

const tlStyles = StyleSheet.create({
  heading: { fontSize: 18, fontWeight: "800", color: colors.primaryText },
  subheading: { color: colors.mutedText, fontSize: 12, marginTop: 4 },
  sectionHeading: {
    fontSize: 12,
    fontWeight: "800",
    color: colors.mutedText,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    marginBottom: 12,
    marginTop: 4,
  },
  dot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  dotPulse: {
    shadowColor: colors.warningAmber,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 4,
  },
  rail: { width: 2, flex: 1, marginTop: 4, minHeight: 24 },
  title: { fontWeight: "800", color: colors.primaryText, fontSize: 15, flex: 1 },
  date: { color: colors.mutedText, marginTop: 3, fontSize: 12 },
  description: {
    color: colors.mutedText,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: colors.inputBg,
  },
  nextChip: {
    backgroundColor: colors.warningAmber,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  nextChipText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800", letterSpacing: 0.5 },
  legendRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 14,
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    flexWrap: "wrap",
  },
});

function DocumentsTab({
  docs,
  onAdd,
  onDelete,
}: {
  docs: { id: string; name: string; doc_type: string; created_at: string }[];
  onAdd: () => void;
  onDelete: (id: string) => void;
}) {
  return (
    <Card testID="documents-card">
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <View>
          <Text style={{ fontSize: 18, fontWeight: "800", color: colors.primaryText }}>Documents</Text>
          <Text style={{ color: colors.mutedText, marginTop: 2 }}>Keep important paperwork in one place</Text>
        </View>
        <TouchableOpacity onPress={onAdd} style={styles.addBtn} testID="add-document-button">
          <Plus size={16} color="#FFFFFF" />
          <Text style={styles.addBtnText}>Add</Text>
        </TouchableOpacity>
      </View>
      {docs.length === 0 ? (
        <View style={{ alignItems: "center", paddingVertical: 24 }}>
          <CirclePlus size={36} color="#CBD5E1" />
          <Text style={{ color: colors.mutedText, marginTop: 8 }}>No documents added yet</Text>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          {docs.map((d) => (
            <View key={d.id} style={tripStyles.row}>
              <View style={tripStyles.iconBox}>
                <Calendar size={18} color={colors.accentIndigo} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={tripStyles.country}>{d.name}</Text>
                <Text style={tripStyles.dateRange}>{d.doc_type}</Text>
              </View>
              <TouchableOpacity onPress={() => onDelete(d.id)} testID={`delete-doc-${d.id}`}>
                <Trash2 size={18} color={colors.dangerRed} />
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}
    </Card>
  );
}

function ExportPdfButton({ isPremium, onUpgrade }: { isPremium: boolean; onUpgrade: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (!isPremium) {
    return (
      <TouchableOpacity
        onPress={onUpgrade}
        style={[styles.bigCta, { backgroundColor: colors.accentIndigo }]}
        testID="export-pdf-button"
      >
        <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>🔒 PDF Immigration Report — Premium</Text>
      </TouchableOpacity>
    );
  }
  const handle = async () => {
    setBusy(true);
    setMsg(null);
    const r = await downloadPdfReport();
    setBusy(false);
    if (r.ok) {
      if (r.method === "saved" && r.location) setMsg(`PDF saved to ${r.location} ✓`);
      else if (r.method === "shared") setMsg("Choose 'Save to Files' or a folder ✓");
      else setMsg("PDF downloaded ✓");
    } else {
      setMsg(r.error || "Failed");
    }
    setTimeout(() => setMsg(null), 5000);
  };
  return (
    <View>
      <TouchableOpacity
        onPress={handle}
        disabled={busy}
        style={[styles.bigCta, busy && { opacity: 0.7 }]}
        testID="export-pdf-button"
      >
        {busy ? <ActivityIndicator color="#FFFFFF" /> : (
          <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>📄 Download Immigration Report (PDF)</Text>
        )}
      </TouchableOpacity>
      {msg && (
        <Text
          style={{
            color: msg.includes("✓") ? colors.successGreenDark : colors.dangerRed,
            textAlign: "center",
            marginTop: 8,
            fontWeight: "600",
          }}
          testID="export-pdf-status"
        >
          {msg}
        </Text>
      )}
    </View>
  );
}


function ExportCsvButton({ isPremium, onUpgrade }: { isPremium: boolean; onUpgrade: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (!isPremium) {
    return (
      <TouchableOpacity
        onPress={onUpgrade}
        style={[styles.bigCta, { backgroundColor: colors.accentIndigo }]}
        testID="export-csv-button"
      >
        <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>Unlock with Premium</Text>
      </TouchableOpacity>
    );
  }
  const handle = async () => {
    setBusy(true);
    setMsg(null);
    const r = await downloadCsvExport();
    setBusy(false);
    if (r.ok) {
      if (r.method === "saved" && r.location) {
        setMsg(`Saved to ${r.location} ✓`);
      } else if (r.method === "shared") {
        setMsg("Choose 'Save to Files' or a folder ✓");
      } else {
        setMsg("Downloaded ✓");
      }
    } else {
      setMsg(r.error || "Failed");
    }
    setTimeout(() => setMsg(null), 5000);
  };
  return (
    <View>
      <TouchableOpacity
        onPress={handle}
        disabled={busy}
        style={[styles.bigCta, busy && { opacity: 0.7 }]}
        testID="export-csv-button"
      >
        {busy ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>Export CSV</Text>
        )}
      </TouchableOpacity>
      {msg && (
        <Text
          style={{
            color: msg.includes("✓") ? colors.successGreenDark : colors.dangerRed,
            textAlign: "center",
            marginTop: 8,
            fontWeight: "600",
          }}
          testID="export-csv-status"
        >
          {msg}
        </Text>
      )}
    </View>
  );
}


function RemindersTab({ reminders }: { reminders: Reminder[] }) {
  if (reminders.length === 0) {
    return (
      <Card>
        <View style={{ alignItems: "center", paddingVertical: 24 }}>
          <CheckCircle2 size={36} color={colors.successGreen} />
          <Text style={{ fontWeight: "700", color: colors.primaryText, marginTop: 8 }}>You&apos;re all clear</Text>
          <Text style={{ color: colors.mutedText, marginTop: 4, textAlign: "center" }}>
            No urgent reminders. We&apos;ll alert you when action is needed.
          </Text>
        </View>
      </Card>
    );
  }
  return (
    <View style={{ gap: 12 }}>
      {reminders.map((r) => (
        <Card key={r.id} testID={`reminder-${r.id}`}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor:
                  r.severity === "urgent" ? colors.dangerBg : r.severity === "info" ? colors.accentIndigoSoft : "rgba(245, 158, 11, 0.15)",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {r.severity === "urgent" ? (
                <AlertTriangle size={18} color={colors.dangerRed} />
              ) : r.severity === "info" ? (
                <CircleAlert size={18} color={colors.accentIndigo} />
              ) : (
                <AlertCircle size={18} color="#B45309" />
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: "800", color: r.severity === "urgent" ? colors.dangerRed : colors.primaryText, fontSize: 15 }}>
                {r.title}
              </Text>
              <Text style={{ color: colors.mutedText, marginTop: 4 }}>{r.body}</Text>
            </View>
          </View>
        </Card>
      ))}
    </View>
  );
}

function LearnTab({ onOpen }: { onOpen: () => void }) {
  const router = useRouter();
  const QUICK = [
    { key: "skilled_worker", label: "Skilled Worker visa", slug: "skilled-worker-visa" },
    { key: "spouse", label: "UK family visa", slug: "uk-family-visa" },
    { key: "graduate", label: "Graduate visa", slug: "graduate-visa" },
    { key: "global_talent", label: "Global Talent visa", slug: "global-talent" },
    { key: "student", label: "Student visa", slug: "student-visa" },
    { key: "ilr", label: "Indefinite Leave to Remain", slug: "indefinite-leave-to-remain" },
    { key: "citizenship", label: "British citizenship", slug: "british-citizenship" },
    { key: "fees", label: "Visa fees", slug: "visa-fees" },
  ];
  return (
    <Card testID="learn-quick-card">
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 }}>
        <Info size={20} color={colors.accentIndigo} />
        <Text style={{ fontSize: 18, fontWeight: "800", color: colors.primaryText }}>UK gov.uk guidance</Text>
      </View>
      <Text style={{ color: colors.mutedText, marginBottom: 16 }}>
        Live-fetched from gov.uk under the Open Government Licence. Tap a topic for the full guide.
      </Text>
      <View style={{ gap: 10 }}>
        {QUICK.map((q) => (
          <Pressable
            key={q.key}
            onPress={() => router.push({ pathname: "/info/[slug]", params: { slug: q.slug, title: q.label } })}
            style={learnStyles.quickRow}
            testID={`learn-quick-${q.key}`}
          >
            <View style={learnStyles.quickIcon}>
              <Info size={16} color={colors.accentIndigo} />
            </View>
            <Text style={learnStyles.quickLabel}>{q.label}</Text>
            <ChevronRight size={18} color={colors.mutedText} />
          </Pressable>
        ))}
      </View>
      <Pressable onPress={onOpen} style={learnStyles.openAllBtn} testID="learn-open-all-button">
        <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>Open full Learn page</Text>
      </Pressable>
    </Card>
  );
}

const learnStyles = StyleSheet.create({
  quickRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: colors.accentIndigoSoft,
  },
  quickIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  quickLabel: { flex: 1, color: colors.primaryText, fontWeight: "600" },
  openAllBtn: {
    backgroundColor: colors.primaryCta,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 16,
  },
});



const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 16,
  },
  helloText: { color: colors.mutedText, fontSize: 14 },
  headerTitle: { color: colors.primaryText, fontSize: 30, fontWeight: "900", letterSpacing: -1 },
  settingsBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  section: { marginBottom: 8 },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 24,
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 18, fontWeight: "800", color: colors.primaryText },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: colors.primaryCta,
  },
  addBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 13 },
  addBtnGhost: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: colors.accentIndigoSoft,
  },
  addBtnGhostText: { color: colors.accentIndigo, fontWeight: "700", fontSize: 12 },
  loadingBox: { paddingVertical: 32, alignItems: "center" },
  dotsRow: { flexDirection: "row", justifyContent: "center", gap: 6, marginTop: 12 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#CBD5E1" },
  dotActive: { backgroundColor: colors.accentIndigo, width: 18 },
  tabBarWrap: {},
  tabBarBg: { paddingHorizontal: 16, paddingVertical: 6 },
  tabContent: { paddingHorizontal: 16, paddingTop: 8 },
  bigCta: {
    backgroundColor: colors.primaryCta,
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  upgradePill: {
    backgroundColor: colors.accentIndigo,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
  },
  nextActionBox: {
    backgroundColor: colors.accentIndigoSoft,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "rgba(79, 70, 229, 0.2)",
  },
  nextActionCta: {
    backgroundColor: colors.accentIndigo,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 16,
    alignSelf: "flex-start",
  },
});

const carouselStyles = StyleSheet.create({
  cardWrap: { paddingHorizontal: 16 },
  topRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  cardTitle: { fontSize: 22, fontWeight: "900", color: colors.primaryText, letterSpacing: -0.5 },
  cardSubtitle: { fontSize: 14, color: colors.mutedText, marginTop: 4 },
  banner: {
    marginTop: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
  },
  bannerTitle: { fontSize: 15, fontWeight: "800" },
  bannerSub: { color: colors.mutedText, marginTop: 2, fontSize: 13 },
  progressLabel: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 18, marginBottom: 8 },
  progressTitle: { color: colors.primaryText, fontWeight: "700" },
  progressPercent: { color: colors.accentIndigo, fontWeight: "800" },
  progressFoot: { color: colors.mutedText, fontSize: 12, marginTop: 6, textAlign: "center" },
  metricsRow: { flexDirection: "row", marginTop: 16 },
  metricBlock: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  metricHeader: { flexDirection: "row", alignItems: "center", gap: 6 },
  metricLabel: { color: colors.mutedText, fontSize: 13 },
  metricValue: { fontSize: 18, fontWeight: "800", color: colors.primaryText, marginLeft: 24 },
  bigMetric: { fontSize: 40, fontWeight: "900", color: colors.accentIndigo, marginLeft: 24 },
  divider: { height: 1, backgroundColor: colors.borderLight, marginTop: 16 },
  renewalRow: { flexDirection: "row", alignItems: "center", marginTop: 16 },
  renewalLabel: { color: colors.mutedText, fontSize: 13 },
  renewalDays: { fontSize: 18, fontWeight: "800", color: colors.primaryText, marginTop: 2 },
  infoBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.accentIndigoSoft,
    alignItems: "center",
    justifyContent: "center",
  },
});

const tripStyles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.accentIndigoSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  country: { color: colors.primaryText, fontWeight: "700", fontSize: 15 },
  dateRange: { color: colors.mutedText, fontSize: 13, marginTop: 2 },
  days: { color: colors.accentIndigo, fontWeight: "800", fontSize: 15 },
  deleteBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.dangerBg,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 4,
  },
});

const absenceStyles = StyleSheet.create({
  advisoryBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.accentIndigoSoft,
    borderRadius: 14,
    padding: 12,
    marginVertical: 16,
  },
  windowHint: {
    color: colors.mutedText,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 8,
    fontStyle: "italic",
  },
});
