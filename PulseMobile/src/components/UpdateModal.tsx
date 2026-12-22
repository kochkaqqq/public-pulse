import { useChatWindow } from '../chat/useChatWindow';
import React, { useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { AppText } from './AppText';
import { Spinner } from './Loading';
import { useToast } from './ToastProvider';
import type { AppUpdateInfo } from '../api/appUpdate';
import { appUpdateApi } from '../api/appUpdate';
import { downloadAndInstallApk, formatBytes } from '../utils/updater';
import { colors, radius, spacing, shadow, touchTargetMin } from '../theme/tokens';

export interface UpdateModalProps {
  visible: boolean;
  currentVersion: string;
  updateInfo: AppUpdateInfo | null;
  isExpoGo?: boolean;
  onClose: () => void;
}

export function UpdateModal({
  visible,
  currentVersion,
  updateInfo,
  isExpoGo = false,
  onClose,
}: UpdateModalProps) {
  useChatWindow(visible, onClose);
  const toast = useToast();
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [bytesInfo, setBytesInfo] = useState<{ written: number; total: number } | null>(null);

  if (!updateInfo) return null;

  const handleStartUpdate = async () => {
    if (isExpoGo) {
      Alert.alert(
        'Режим Expo Go',
        'В режиме Expo Go прямая установка APK-файлов операционной системой не поддерживается. Обновление будет установлено при работе в собранном приложении (APK).'
      );
      return;
    }

    if (!updateInfo.HasApkFile) {
      toast.error('Файл не найден', 'Файл обновления пока не загружен на сервер');
      return;
    }

    setDownloading(true);
    setProgress(0);
    setBytesInfo(null);

    const downloadUrl = appUpdateApi.getDownloadUrl(updateInfo.DownloadUrl);
    const fileName = `Pulse-v${updateInfo.LatestVersion}.apk`;

    try {
      await downloadAndInstallApk(downloadUrl, fileName, (percent, written, total) => {
        setProgress(percent);
        setBytesInfo({ written, total });
      });

      toast.success('Файл загружен', 'Запуск установки...');
      onClose();
    } catch (e) {
      console.error('[UpdateModal] Error downloading/installing update:', e);
      toast.error(
        'Ошибка обновления',
        e instanceof Error ? e.message : 'Не удалось скачать или установить файл обновления'
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={downloading ? undefined : onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={downloading ? undefined : onClose} />

        <SafeAreaView style={styles.card} edges={['bottom']}>
          <View style={styles.iconContainer}>
            <MaterialCommunityIcons name="cloud-download" size={32} color={colors.primary} />
          </View>

          <AppText variant="headlineMd" center style={styles.title}>
            Доступно обновление
          </AppText>

          <View style={styles.versionBadges}>
            <View style={styles.badgeNew}>
              <AppText variant="labelMd" color={colors.primary}>
                Новая: v{updateInfo.LatestVersion}
              </AppText>
            </View>
            <AppText variant="bodySm" color={colors.onSurfaceVariant}>
              (текущая: v{currentVersion})
            </AppText>
          </View>

          {updateInfo.FileSizeBytes > 0 && (
            <AppText variant="caption" color={colors.onSurfaceVariant} center style={styles.sizeText}>
              Размер файла: {formatBytes(updateInfo.FileSizeBytes)}
            </AppText>
          )}

          {isExpoGo && (
            <View style={styles.expoGoBanner}>
              <MaterialCommunityIcons name="information" size={18} color={colors.primary} />
              <AppText variant="bodySm" color={colors.primary} style={styles.expoGoText}>
                В режиме Expo Go установка APK недоступна. Функция работает в собранном APK.
              </AppText>
            </View>
          )}

          {!!updateInfo.ReleaseNotes && (
            <View style={styles.notesBox}>
              <AppText variant="labelSm" color={colors.onSurfaceVariant} style={styles.notesTitle}>
                ЧТО НОВОГО:
              </AppText>
              <ScrollView style={styles.notesScroll} showsVerticalScrollIndicator={false}>
                <AppText variant="bodyMd" color={colors.onSurface}>
                  {updateInfo.ReleaseNotes}
                </AppText>
              </ScrollView>
            </View>
          )}

          {downloading && (
            <View style={styles.progressSection}>
              <View style={styles.progressBarBg}>
                <View style={[styles.progressBarFill, { width: `${progress}%` }]} />
              </View>
              <View style={styles.progressTextRow}>
                <AppText variant="labelSm" color={colors.primary}>
                  Загрузка: {progress}%
                </AppText>
                {bytesInfo && bytesInfo.total > 0 && (
                  <AppText variant="caption" color={colors.onSurfaceVariant}>
                    {formatBytes(bytesInfo.written)} / {formatBytes(bytesInfo.total)}
                  </AppText>
                )}
              </View>
            </View>
          )}

          <View style={styles.actions}>
            {!downloading ? (
              <>
                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={() => void handleStartUpdate()}
                  activeOpacity={0.85}
                >
                  <MaterialCommunityIcons name="download" size={20} color={colors.onPrimary} />
                  <AppText variant="labelLg" color={colors.onPrimary}>
                    Скачать и установить
                  </AppText>
                </TouchableOpacity>

                <TouchableOpacity style={styles.secondaryBtn} onPress={onClose} activeOpacity={0.7}>
                  <AppText variant="labelLg" color={colors.onSurfaceVariant}>
                    Позже
                  </AppText>
                </TouchableOpacity>
              </>
            ) : (
              <View style={styles.downloadingRow}>
                <Spinner size="small" />
                <AppText variant="bodyMd" color={colors.onSurfaceVariant}>
                  Скачивание обновления...
                </AppText>
              </View>
            )}
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(18,28,40,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.xl,
    padding: spacing.xl,
    alignItems: 'center',
    ...shadow.card,
  },
  iconContainer: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  title: {
    marginBottom: spacing.xs,
  },
  versionBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  badgeNew: {
    backgroundColor: colors.surfaceContainerLow,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  sizeText: {
    marginBottom: spacing.md,
  },
  expoGoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surfaceContainerLow,
    padding: spacing.sm,
    borderRadius: radius.md,
    marginBottom: spacing.md,
    width: '100%',
  },
  expoGoText: {
    flex: 1,
  },
  notesBox: {
    width: '100%',
    backgroundColor: colors.surfaceContainerLow,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.lg,
    maxHeight: 140,
  },
  notesTitle: {
    marginBottom: spacing.xs,
    letterSpacing: 0.05,
  },
  notesScroll: {
    maxHeight: 100,
  },
  progressSection: {
    width: '100%',
    marginBottom: spacing.lg,
    gap: spacing.xs,
  },
  progressBarBg: {
    width: '100%',
    height: 8,
    backgroundColor: colors.surfaceContainerHigh,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: colors.primary,
    borderRadius: 4,
  },
  progressTextRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  actions: {
    width: '100%',
    gap: spacing.sm,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 48,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
  },
  secondaryBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 40,
  },
  downloadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
});
