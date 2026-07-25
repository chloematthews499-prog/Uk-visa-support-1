/**
 * Settings screen.
 */
import React, { useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  AlertTriangle,
  Bell,
  ChevronLeft,
  ChevronRight,
  FileText,
  LogOut,
  Mail,
  Shield,
  Sparkles,
  Trash2,
  User,
  X,
} from "lucide-react-native";

import { useAuth } from "@/src/context/AuthContext";
import { colors } from "@/src/lib/theme";
import { Card } from "@/src/components/UI";
import { api } from "@/src/lib/api";

export default function Settings() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const canConfirm = confirmText.trim().toUpperCase() === "DELETE";

  const onConfirmDelete = async () => {
    if (!canConfirm) return;
    setDeleteError(null);
    setDeleting(true);
    try {
      await api.deleteAccount();
      await signOut();
      setDeleteOpen(false);
      router.replace("/landing");
    } catch (e: any) {
      setDeleteError(e?.message || "Failed to delete account. Please try again.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <LinearGradient colors={[colors.bgStart, colors.bgEnd]} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} testID="settings-back-button">
            <ChevronLeft size={22} color={colors.primaryText} />
          </Pressable>
          <Text style={styles.headerTitle}>Settings</Text>
          <View style={{ width: 40 }} />
        </View>
        <ScrollView contentContainerStyle={styles.scroll}>
          <Card testID="account-card">
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 }}>
              <View style={styles.avatar}>
                <User size={22} color={colors.accentIndigo} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "800", color: colors.primaryText, fontSize: 16 }}>{user?.name || "Member"}</Text>
                <Text style={{ color: colors.mutedText, marginTop: 2 }}>{user?.email}</Text>
              </View>
              {user?.is_premium && (
                <View style={styles.premiumPill}>
                  <Sparkles size={12} color="#FFFFFF" />
                  <Text style={{ color: "#FFFFFF", fontWeight: "800", fontSize: 11, marginLeft: 4 }}>PREMIUM</Text>
                </View>
              )}
            </View>
          </Card>

          <View style={{ height: 16 }} />
          <Card>
            <Row icon={<Sparkles size={20} color={colors.accentIndigo} />} label={user?.is_premium ? "Manage subscription" : "Upgrade to Premium"} onPress={() => router.push("/upgrade")} testID="settings-upgrade-row" />
            <Divider />
            <Row icon={<Bell size={20} color={colors.accentIndigo} />} label="Notification preferences" onPress={() => router.push("/notifications-prefs")} testID="settings-notifications-row" />
            <Divider />
            <Row icon={<Mail size={20} color={colors.accentIndigo} />} label="Contact support" onPress={() => router.push("/support")} testID="settings-support-row" />
            <Divider />
            <Row icon={<Shield size={20} color={colors.accentIndigo} />} label="Privacy policy" onPress={() => router.push("/privacy")} testID="settings-privacy-row" />
            <Divider />
            <Row icon={<FileText size={20} color={colors.accentIndigo} />} label="Terms of service" onPress={() => router.push("/terms")} testID="settings-terms-row" />
            <Divider />
            <Row
              icon={<LogOut size={20} color={colors.dangerRed} />}
              label="Sign out"
              danger
              onPress={async () => {
                await signOut();
                router.replace("/landing");
              }}
              testID="settings-signout-row"
            />
          </Card>

          <View style={{ height: 16 }} />
          <Card testID="danger-zone-card">
            <Text style={styles.dangerZoneTitle}>Danger zone</Text>
            <Text style={styles.dangerZoneHint}>
              Permanently delete your account and all your data. This cannot be undone.
            </Text>
            <Pressable
              onPress={() => {
                setDeleteError(null);
                setConfirmText("");
                setDeleteOpen(true);
              }}
              style={styles.dangerBtn}
              testID="settings-delete-account-row"
            >
              <Trash2 size={18} color={colors.dangerRed} />
              <Text style={styles.dangerBtnText}>Delete my account</Text>
            </Pressable>
          </Card>

          <Text style={styles.footnote}>UK Visas Checklist helps track your visa timeline. Not legal advice. Always consult an immigration advisor for important decisions.</Text>
        </ScrollView>

        {/* Delete-account confirmation modal */}
        <Modal
          visible={deleteOpen}
          transparent
          animationType="fade"
          onRequestClose={() => !deleting && setDeleteOpen(false)}
        >
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => !deleting && setDeleteOpen(false)}
          >
            <Pressable style={styles.modalSheet} onPress={(e) => e.stopPropagation()}>
              <View style={styles.modalHeader}>
                <View style={styles.warnIconWrap}>
                  <AlertTriangle size={22} color={colors.dangerRed} />
                </View>
                <Text style={styles.modalTitle}>Delete your account?</Text>
                <Pressable
                  onPress={() => !deleting && setDeleteOpen(false)}
                  hitSlop={12}
                  style={styles.modalClose}
                  testID="delete-account-modal-close"
                >
                  <X size={20} color={colors.primaryText} />
                </Pressable>
              </View>

              <Text style={styles.modalBody}>
                This will <Text style={{ fontWeight: "700" }}>permanently</Text> delete your account and remove all of your data, including:
              </Text>
              <View style={{ marginTop: 8, gap: 4 }}>
                <BulletLine text="All visas & documents" />
                <BulletLine text="All travel history" />
                <BulletLine text="All reminders & preferences" />
                <BulletLine text="Any active subscription (will be cancelled)" />
              </View>
              <Text style={[styles.modalBody, { marginTop: 12 }]}>
                This action <Text style={{ fontWeight: "700" }}>cannot be undone</Text>.
              </Text>

              <Text style={styles.confirmLabel}>Type DELETE to confirm</Text>
              <TextInput
                style={styles.confirmInput}
                value={confirmText}
                onChangeText={setConfirmText}
                placeholder="DELETE"
                placeholderTextColor={colors.mutedText}
                autoCapitalize="characters"
                autoCorrect={false}
                editable={!deleting}
                testID="delete-account-confirm-input"
              />

              {deleteError && (
                <Text style={styles.modalError} testID="delete-account-error">
                  {deleteError}
                </Text>
              )}

              <View style={styles.modalActions}>
                <Pressable
                  onPress={() => !deleting && setDeleteOpen(false)}
                  style={styles.cancelBtn}
                  disabled={deleting}
                  testID="delete-account-cancel"
                >
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </Pressable>
                <Pressable
                  onPress={onConfirmDelete}
                  style={[styles.confirmDeleteBtn, (!canConfirm || deleting) && styles.confirmDeleteBtnDisabled]}
                  disabled={!canConfirm || deleting}
                  testID="delete-account-confirm"
                >
                  {deleting ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.confirmDeleteBtnText}>Delete my account</Text>
                  )}
                </Pressable>
              </View>
            </Pressable>
          </Pressable>
        </Modal>
      </SafeAreaView>
    </LinearGradient>
  );
}

function BulletLine({ text }: { text: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
      <Text style={{ color: colors.mutedText, fontWeight: "700" }}>·</Text>
      <Text style={{ flex: 1, color: colors.mutedText, fontSize: 13, lineHeight: 19 }}>{text}</Text>
    </View>
  );
}

function Row({ icon, label, onPress, danger, testID }: { icon: React.ReactNode; label: string; onPress: () => void; danger?: boolean; testID?: string }) {
  return (
    <Pressable onPress={onPress} style={styles.row} testID={testID}>
      {icon}
      <Text style={{ flex: 1, color: danger ? colors.dangerRed : colors.primaryText, fontWeight: "600", fontSize: 15 }}>{label}</Text>
      <ChevronRight size={18} color={colors.mutedText} />
    </Pressable>
  );
}
function Divider() {
  return <View style={{ height: 1, backgroundColor: colors.borderLight, marginVertical: 4 }} />;
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 24, paddingTop: 8, paddingBottom: 8 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 18, fontWeight: "800", color: colors.primaryText },
  scroll: { padding: 24, paddingBottom: 48 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accentIndigoSoft, alignItems: "center", justifyContent: "center" },
  premiumPill: { flexDirection: "row", alignItems: "center", backgroundColor: colors.accentIndigo, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14 },
  footnote: { textAlign: "center", color: colors.mutedText, fontSize: 12, marginTop: 24, lineHeight: 18 },

  // Danger zone
  dangerZoneTitle: {
    color: colors.dangerRed,
    fontWeight: "800",
    fontSize: 14,
    letterSpacing: 0.4,
    textTransform: "uppercase",
    marginBottom: 6,
  },
  dangerZoneHint: {
    color: colors.mutedText,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 14,
  },
  dangerBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  dangerBtnText: {
    color: colors.dangerRed,
    fontWeight: "700",
    fontSize: 15,
  },

  // Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(11, 23, 51, 0.55)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  modalSheet: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: colors.surface,
    borderRadius: 22,
    padding: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 24,
    elevation: 10,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 10,
  },
  warnIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.dangerBg,
    alignItems: "center",
    justifyContent: "center",
  },
  modalTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: "800",
    color: colors.primaryText,
  },
  modalClose: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.inputBg,
    alignItems: "center",
    justifyContent: "center",
  },
  modalBody: {
    color: colors.primaryText,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 4,
  },
  confirmLabel: {
    color: colors.primaryText,
    fontSize: 13,
    fontWeight: "600",
    marginTop: 16,
    marginBottom: 6,
  },
  confirmInput: {
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.primaryText,
    backgroundColor: colors.inputBg,
    letterSpacing: 1,
  },
  modalError: {
    color: colors.dangerRed,
    fontSize: 13,
    marginTop: 8,
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 18,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: colors.inputBg,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtnText: {
    color: colors.primaryText,
    fontWeight: "700",
    fontSize: 15,
  },
  confirmDeleteBtn: {
    flex: 1.4,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: colors.dangerRed,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmDeleteBtnDisabled: {
    opacity: 0.5,
  },
  confirmDeleteBtnText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 15,
  },
});
