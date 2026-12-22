import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useReportQueue } from '../contexts/ReportQueueContext';
import { AppText } from './AppText';
import { colors, radius, shadow, spacing } from '../theme/tokens';

export function ReportQueueBanner() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { queue, activeItem } = useReportQueue();

  if (queue.length === 0) {
    return null;
  }

  const failedItems = queue.filter((it) => it.status === 'failed');
  const pendingItems = queue.filter((it) => it.status === 'pending');

  let bg: string = colors.primary;
  let iconName: keyof typeof MaterialCommunityIcons.glyphMap = 'cloud-upload-outline';
  let title = 'Отправка отчёта…';
  let subtitle = '';

  if (activeItem) {
    bg = colors.primary;
    iconName = 'cloud-sync-outline';
    title = `Выезд №${activeItem.experienceId}`;
    subtitle = activeItem.progress.stepText || 'Загрузка данных…';
  } else if (failedItems.length > 0) {
    bg = colors.error;
    iconName = 'alert-circle-outline';
    title = `Ошибка отправки (${failedItems.length})`;
    subtitle = failedItems[0].lastError ?? 'Нажмите, чтобы открыть';
  } else if (pendingItems.length > 0) {
    bg = colors.surfaceContainerHigh;
    iconName = 'clock-outline';
    title = `В очереди (${pendingItems.length})`;
    subtitle = 'Ожидание отправки…';
  }

  return (
    <View style={[styles.container, { bottom: Math.max(insets.bottom + 56, 72) }]}>
      <TouchableOpacity
        style={[styles.banner, { backgroundColor: bg }]}
        activeOpacity={0.88}
        onPress={() => router.push({ pathname: '/(tabs)/reports', params: { tab: 'all' } })}
      >
        <View style={styles.iconWrap}>
          {activeItem ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <MaterialCommunityIcons name={iconName} size={22} color="#ffffff" />
          )}
        </View>

        <View style={styles.textWrap}>
          <AppText variant="labelMd" color="#ffffff" weight="bold" numberOfLines={1}>
            {title}
          </AppText>
          <AppText variant="caption" color="rgba(255,255,255,0.85)" numberOfLines={1}>
            {subtitle}
          </AppText>
        </View>

        <View style={styles.actionWrap}>
          <View style={styles.badge}>
            <AppText variant="labelSm" color="#ffffff" weight="bold">
              {queue.length}
            </AppText>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={20} color="rgba(255,255,255,0.8)" />
        </View>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 9999,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    ...shadow.card,
    gap: spacing.sm,
  },
  iconWrap: {
    width: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
  },
  actionWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  badge: {
    backgroundColor: 'rgba(255,255,255,0.25)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 12,
  },
});
