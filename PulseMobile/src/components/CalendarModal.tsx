import { useChatWindow } from '../chat/useChatWindow';
import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { AppText } from './AppText';
import {
  MONTHS_GENITIVE,
  WEEKDAYS_SHORT,
  buildMonthGrid,
  isSameDay,
  isSameMonth,
} from '../utils/date';
import { colors, radius, spacing, touchTargetMin } from '../theme/tokens';

export interface CalendarModalProps {
  visible: boolean;
  value: Date;
  onClose: () => void;
  /** Called immediately when a day is picked; the sheet closes itself. */
  onSelect: (d: Date) => void;
}

export function CalendarModal({ visible, value, onClose, onSelect }: CalendarModalProps) {
  useChatWindow(visible, onClose);
  const [viewMonth, setViewMonth] = useState(() => new Date(value.getFullYear(), value.getMonth(), 1));

  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const grid = buildMonthGrid(year, month);
  const today = new Date();

  const shiftMonth = (delta: number) => {
    setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1));
  };

  const pick = (d: Date) => {
    onSelect(d);
    onClose();
  };

  const resetToToday = () => {
    setViewMonth(new Date(today.getFullYear(), today.getMonth(), 1));
    pick(new Date(today.getFullYear(), today.getMonth(), today.getDate()));
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <SafeAreaView style={styles.sheet} edges={['bottom']}>
          <View style={styles.handle} />

          <View style={styles.header}>
            <AppText variant="titleMd">Выбор даты</AppText>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <MaterialCommunityIcons name="close" size={24} color={colors.onSurfaceVariant} />
            </TouchableOpacity>
          </View>

          <View style={styles.monthNav}>
            <TouchableOpacity
              style={styles.chevronBtn}
              onPress={() => shiftMonth(-1)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <MaterialCommunityIcons name="chevron-left" size={26} color={colors.primary} />
            </TouchableOpacity>
            <AppText variant="labelLg" color={colors.onSurface}>
              {MONTHS_GENITIVE[month]} {year}
            </AppText>
            <TouchableOpacity
              style={styles.chevronBtn}
              onPress={() => shiftMonth(1)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <MaterialCommunityIcons name="chevron-right" size={26} color={colors.primary} />
            </TouchableOpacity>
          </View>

          <View style={styles.weekRow}>
            {WEEKDAYS_SHORT.map((w) => (
              <View key={w} style={styles.dayCell}>
                <AppText variant="labelSm" color={colors.onSurfaceVariant}>
                  {w}
                </AppText>
              </View>
            ))}
          </View>

          <View style={styles.grid}>
            {grid.map((cell, i) => {
              if (!cell) return <View key={`empty-${i}`} style={styles.dayCell} />;
              const selected = isSameDay(cell, value);
              const isToday = isSameDay(cell, today);
              const inViewMonth = isSameMonth(cell, viewMonth);
              return (
                <View key={cell.toISOString()} style={styles.dayCell}>
                  <TouchableOpacity
                    style={[
                      styles.dayBtn,
                      selected && styles.dayBtnSelected,
                      isToday && !selected && styles.dayBtnToday,
                    ]}
                    onPress={() => pick(cell)}
                    activeOpacity={0.7}
                  >
                    <AppText
                      variant="bodyMd"
                      weight={selected ? 'semibold' : inViewMonth ? 'regular' : 'regular'}
                      color={
                        selected
                          ? colors.onPrimary
                          : inViewMonth
                          ? colors.onSurface
                          : colors.outline
                      }
                    >
                      {cell.getDate()}
                    </AppText>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>

          <View style={styles.footer}>
            <TouchableOpacity style={styles.todayBtn} onPress={resetToToday} activeOpacity={0.8}>
              <MaterialCommunityIcons name="calendar-today" size={18} color={colors.primary} />
              <AppText variant="labelLg" color={colors.primary}>
                Сегодня
              </AppText>
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose} activeOpacity={0.8}>
              <AppText variant="labelLg" color={colors.onSurfaceVariant}>
                Отмена
              </AppText>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(18,28,40,0.4)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surfaceCard,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 16,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.outlineVariant,
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  monthNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
  },
  chevronBtn: {
    width: touchTargetMin,
    height: touchTargetMin,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainerLow,
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: spacing.xs,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayBtnSelected: { backgroundColor: colors.primary },
  dayBtnToday: { borderWidth: 1.5, borderColor: colors.primary },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  todayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minHeight: touchTargetMin,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  cancelBtn: {
    minHeight: touchTargetMin,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});