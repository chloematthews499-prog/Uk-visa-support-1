/**
 * DatePickerField — cross-platform calendar-based date picker.
 * Renders a labeled tappable field that opens a modal calendar (react-native-calendars).
 * Emits selected date in YYYY-MM-DD format.
 */
import React, { useMemo, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Calendar, DateData } from "react-native-calendars";
import { CalendarDays, X } from "lucide-react-native";

import { colors } from "@/src/lib/theme";

export type DatePickerFieldProps = {
  label: string;
  value: string; // YYYY-MM-DD (empty string if unset)
  onChange: (date: string) => void;
  placeholder?: string;
  minDate?: string; // YYYY-MM-DD
  maxDate?: string; // YYYY-MM-DD
  testID?: string;
  helper?: string;
};

function formatHuman(iso: string): string {
  // "2029-01-15" -> "15 Jan 2029"
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const [y, m, d] = iso.split("-").map((n) => parseInt(n, 10));
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  return `${String(d).padStart(2, "0")} ${months[m - 1]} ${y}`;
}

export const DatePickerField: React.FC<DatePickerFieldProps> = ({
  label,
  value,
  onChange,
  placeholder = "Select date",
  minDate,
  maxDate,
  testID,
  helper,
}) => {
  const [open, setOpen] = useState(false);

  const marked = useMemo(() => {
    if (!value) return {};
    return {
      [value]: {
        selected: true,
        selectedColor: colors.accentIndigo,
        selectedTextColor: "#FFFFFF",
      },
    };
  }, [value]);

  const initialDate = useMemo(() => {
    if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    return new Date().toISOString().slice(0, 10);
  }, [value]);

  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        onPress={() => setOpen(true)}
        style={styles.field}
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${label}. ${value ? formatHuman(value) : placeholder}. Opens calendar picker.`}
      >
        <CalendarDays size={18} color={colors.accentIndigo} />
        <Text
          style={[
            styles.fieldText,
            !value && styles.fieldPlaceholder,
          ]}
        >
          {value ? formatHuman(value) : placeholder}
        </Text>
      </Pressable>
      {helper ? <Text style={styles.helper}>{helper}</Text> : null}

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>{label}</Text>
              <Pressable
                onPress={() => setOpen(false)}
                hitSlop={12}
                style={styles.closeBtn}
                testID={testID ? `${testID}-close` : undefined}
              >
                <X size={20} color={colors.primaryText} />
              </Pressable>
            </View>

            <Calendar
              current={initialDate}
              minDate={minDate}
              maxDate={maxDate}
              markedDates={marked}
              enableSwipeMonths
              onDayPress={(day: DateData) => {
                onChange(day.dateString);
                setOpen(false);
              }}
              theme={{
                backgroundColor: colors.surface,
                calendarBackground: colors.surface,
                textSectionTitleColor: colors.mutedText,
                selectedDayBackgroundColor: colors.accentIndigo,
                selectedDayTextColor: "#FFFFFF",
                todayTextColor: colors.accentIndigo,
                dayTextColor: colors.primaryText,
                textDisabledColor: "#C7CBD3",
                arrowColor: colors.accentIndigo,
                monthTextColor: colors.primaryText,
                textMonthFontWeight: "700",
                textDayFontWeight: "500",
                textDayHeaderFontWeight: "600",
              }}
            />

            <View style={styles.actionsRow}>
              {value ? (
                <Pressable
                  onPress={() => {
                    onChange("");
                    setOpen(false);
                  }}
                  style={styles.clearBtn}
                  testID={testID ? `${testID}-clear` : undefined}
                >
                  <Text style={styles.clearBtnText}>Clear</Text>
                </Pressable>
              ) : (
                <View />
              )}
              <Pressable
                onPress={() => {
                  const today = new Date().toISOString().slice(0, 10);
                  if (
                    (minDate && today < minDate) ||
                    (maxDate && today > maxDate)
                  ) {
                    return;
                  }
                  onChange(today);
                  setOpen(false);
                }}
                style={styles.todayBtn}
                testID={testID ? `${testID}-today` : undefined}
              >
                <Text style={styles.todayBtnText}>Today</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: { marginBottom: 14 },
  label: {
    color: colors.primaryText,
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 6,
  },
  field: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: Platform.select({ ios: 14, android: 12, default: 12 }),
    minHeight: 48,
  },
  fieldText: {
    fontSize: 16,
    color: colors.primaryText,
    fontWeight: "500",
    flex: 1,
  },
  fieldPlaceholder: {
    color: colors.mutedText,
    fontWeight: "400",
  },
  helper: {
    color: colors.mutedText,
    fontSize: 12,
    marginTop: 4,
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(11, 23, 51, 0.45)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  sheet: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 24,
    elevation: 10,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    paddingTop: 4,
    paddingBottom: 8,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.primaryText,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.inputBg,
    alignItems: "center",
    justifyContent: "center",
  },
  actionsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 4,
  },
  clearBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.inputBg,
  },
  clearBtnText: {
    color: colors.mutedText,
    fontWeight: "600",
  },
  todayBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.accentIndigoSoft,
  },
  todayBtnText: {
    color: colors.accentIndigo,
    fontWeight: "700",
  },
});

export default DatePickerField;
