import { useChatWindow } from '../chat/useChatWindow';
import React from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useReportQueue, type ReportQueueItem } from '../contexts/ReportQueueContext';
import { AppText } from './AppText';
import { colors, radius, spacing, touchTargetMin } from '../theme/tokens';
import { formatDateTimeShort } from '../utils/date';

export function ReportQueueSheet() {
  const { queue, isSheetOpen, closeSheet, retryItem, retryAllFailed, removeItem } = useReportQueue();

  useChatWindow(isSheetOpen, closeSheet);
  const failedCount = queue.filter((it) => it.status === 'failed').length;

  return (
    <Modal visible={isSheetOpen} transparent animationType="slide" onRequestClose={closeSheet}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={closeSheet} />
        <SafeAreaView style={styles.sheet} edges={['bottom']}>
          <View style={styles.handle} />

          <View style={styles.header}>
            <View style={styles.titleWrap}>
              <AppText variant="headlineMd">Очередь отправки</AppText>
              <AppText variant="caption" color={colors.onSurfaceVariant}>
                {queue.length === 0 ? 'Все отчёты синхронизированы' : `${queue.length} в очереди`}
              </AppText>
            </View>

            <View style={styles.headerActions}>
              {failedCount > 1 && (
                <TouchableOpacity
                  style={styles.retryAllBtn}
                  onPress={retryAllFailed}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <MaterialCommunityIcons name="reload" size={16} color={colors.primary} />
                  <AppText variant="labelSm" color={colors.primary}>
                    Повторить все
                  </AppText>
                </TouchableOpacity>
              )}
              <TouchableOpacity onPress={closeSheet} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <MaterialCommunityIcons name="close" size={24} color={colors.onSurfaceVariant} />
              </TouchableOpacity>
            </View>
          </View>

          {queue.length === 0 ? (
            <View style={styles.emptyWrap}>
              <MaterialCommunityIcons name="cloud-check-outline" size={48} color={colors.success} />
              <AppText variant="titleSm" color={colors.onSurface} style={styles.emptyTitle}>
                Очередь пуста
              </AppText>
              <AppText variant="bodySm" color={colors.onSurfaceVariant} center>
                Все заполненные отчёты и фотографии успешно сохранены на сервере.
              </AppText>
            </View>
          ) : (
            <ScrollView
              style={styles.list}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
            >
              {queue.map((item) => (
                <QueueItemCard
                  key={item.id}
                  item={item}
                  onRetry={() => retryItem(item.id)}
                  onRemove={() => removeItem(item.id)}
                />
              ))}
            </ScrollView>
          )}
        </SafeAreaView>
      </View>
    </Modal>
  );
}

function QueueItemCard({
  item,
  onRetry,
  onRemove,
}: {
  item: ReportQueueItem;
  onRetry: () => void;
  onRemove: () => void;
}) {
  const isBusy =
    item.status === 'compressing' ||
    item.status === 'uploading_media' ||
    item.status === 'saving_report';

  const isFailed = item.status === 'failed';
  const isSuccess = item.status === 'success';

  let statusBg: string = colors.surfaceContainerHigh;
  let statusFg: string = colors.onSurfaceVariant;
  let statusText = 'Ожидает отправки';

  if (isBusy) {
    statusBg = colors.primary;
    statusFg = '#ffffff';
    statusText = item.progress.stepText;
  } else if (isFailed) {
    statusBg = colors.errorContainer;
    statusFg = colors.onErrorContainer;
    statusText = item.lastError ? `Ошибка: ${item.lastError}` : 'Ошибка сети';
  } else if (isSuccess) {
    statusBg = '#DCFCE7';
    statusFg = '#166534';
    statusText = 'Успешно отправлен';
  }

  const mediaList = item.payload.media;
  const s3UploadedCount = mediaList.filter((m) => m.isUploadedToS3).length;

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.cardHeaderLeft}>
          <AppText variant="titleSm" color={colors.onSurface}>
            Выезд №{item.experienceId}
          </AppText>
          <AppText variant="caption" color={colors.onSurfaceVariant}>
            {formatDateTimeShort(item.createdAt)}
          </AppText>
        </View>

        <TouchableOpacity onPress={onRemove} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <MaterialCommunityIcons name="trash-can-outline" size={20} color={colors.outline} />
        </TouchableOpacity>
      </View>

      <View style={[styles.statusBadge, { backgroundColor: statusBg }]}>
        {isBusy && <ActivityIndicator size="small" color={statusFg} style={styles.badgeSpinner} />}
        {isFailed && <MaterialCommunityIcons name="alert-circle-outline" size={16} color={statusFg} style={styles.badgeSpinner} />}
        {isSuccess && <MaterialCommunityIcons name="check-circle-outline" size={16} color={statusFg} style={styles.badgeSpinner} />}
        <AppText variant="caption" color={statusFg} weight="semibold" style={styles.statusText} numberOfLines={2}>
          {statusText}
        </AppText>
      </View>

      {mediaList.length > 0 && (
        <View style={styles.mediaWrap}>
          <AppText variant="caption" color={colors.onSurfaceVariant}>
            Медиафайлы ({s3UploadedCount}/{mediaList.length} в S3):
          </AppText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.mediaScroll}>
            {mediaList.map((m) => (
              <View key={m.id} style={styles.mediaThumbWrap}>
                <Image source={{ uri: m.localUri }} style={styles.mediaThumb} />
                <View
                  style={[
                    styles.mediaStatusDot,
                    { backgroundColor: m.isUploadedToS3 ? colors.success : colors.amber },
                  ]}
                >
                  <MaterialCommunityIcons
                    name={m.isUploadedToS3 ? 'check' : 'cloud-upload'}
                    size={10}
                    color="#ffffff"
                  />
                </View>
              </View>
            ))}
          </ScrollView>
        </View>
      )}

      {isFailed && (
        <TouchableOpacity style={styles.retryBtn} activeOpacity={0.8} onPress={onRetry}>
          <MaterialCommunityIcons name="reload" size={16} color={colors.onPrimary} />
          <AppText variant="labelMd" color={colors.onPrimary}>
            Повторить отправку
          </AppText>
        </TouchableOpacity>
      )}
    </View>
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
    maxHeight: '85%',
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
    marginBottom: 12,
  },
  titleWrap: { flex: 1 },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  retryAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surfaceContainerHigh,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.sm,
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    gap: spacing.sm,
  },
  emptyTitle: {
    marginTop: 4,
  },
  list: {
    flexShrink: 1,
  },
  listContent: {
    gap: spacing.sm,
    paddingBottom: spacing.md,
  },
  card: {
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  cardHeaderLeft: {
    gap: 2,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.sm,
  },
  badgeSpinner: {
    marginRight: 6,
  },
  statusText: {
    flex: 1,
  },
  mediaWrap: {
    gap: 6,
    marginTop: 2,
  },
  mediaScroll: {
    flexDirection: 'row',
    gap: 8,
  },
  mediaThumbWrap: {
    position: 'relative',
    width: 48,
    height: 48,
    borderRadius: radius.sm,
    overflow: 'hidden',
    marginRight: 8,
  },
  mediaThumb: {
    width: '100%',
    height: '100%',
    backgroundColor: colors.surfaceContainerHigh,
  },
  mediaStatusDot: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.primary,
    minHeight: 40,
    borderRadius: radius.sm,
    marginTop: 4,
  },
});
