import { useChatPush } from '../../src/chat/PushProvider';
import { useWorkersSelection } from '../../src/hooks/useWorkersSelection';
import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuth } from '../../src/store/auth';
import { useToast } from '../../src/components/ToastProvider';
import { AppText } from '../../src/components/AppText';
import { Monogram } from '../../src/components/Monogram';
import { Spinner } from '../../src/components/Loading';
import { UpdateModal } from '../../src/components/UpdateModal';
import { appUpdateApi, type AppUpdateInfo } from '../../src/api/appUpdate';
import { isNewerVersion } from '../../src/utils/updater';
import { colors, radius, spacing, shadow, touchTargetMin } from '../../src/theme/tokens';
import {
  IS_EXPO_GO,
} from '../../src/utils/notifications';

const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';

export default function SettingsScreen() {
  const { worker, logout } = useAuth();
  const { data: workers } = useWorkersSelection();
  const profileName = workers?.find(item => item.Id === worker?.Id)?.Name ?? worker?.Name ?? '';
  const toast = useToast();

  const [busy, setBusy] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState<AppUpdateInfo | null>(null);

  const push = useChatPush();
  const registered = push.enabled;
  const handleEnableNotifications = async () => {
    if (busy) return;
    setBusy(true);
    try { await push.enable(); }
    catch (error) { toast.error('Уведомления', String(error)); }
    finally { setBusy(false); }
  };

  const handleCheckUpdate = async () => {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    try {
      const updateInfo = await appUpdateApi.checkUpdate();
      if (isNewerVersion(updateInfo.LatestVersion, APP_VERSION)) {
        setAvailableUpdate(updateInfo);
        setUpdateModalOpen(true);
      } else {
        toast.info('Обновлений нет', `У вас установлена последняя версия (v${APP_VERSION})`);
      }
    } catch (e) {
      toast.error(
        'Ошибка проверки',
        e instanceof Error ? e.message : 'Не удалось связаться с сервером обновлений'
      );
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleLogout = () => {
    Alert.alert('Выйти из аккаунта?', 'Вы выйдете из приложения.', [
      { text: 'Отмена', style: 'cancel' },
      { text: 'Выйти', style: 'destructive', onPress: () => void logout() },
    ]);
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <AppText variant="headlineMd" color={colors.onSurface}>
          Настройки
        </AppText>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {worker ? (
          <View style={styles.profileCard}>
            <Monogram name={profileName} size={44} />
            <View style={styles.profileBody}>
              <AppText variant="titleMd" color={colors.onSurface} numberOfLines={1}>
                {profileName}
              </AppText>
              <AppText variant="bodySm" color={colors.onSurfaceVariant}>
                #{worker.Id}
              </AppText>
            </View>
          </View>
        ) : null}

        <View style={styles.section}>
          <AppText variant="labelMd" color={colors.onSurfaceVariant} style={styles.sectionTitle}>
            Уведомления
          </AppText>
          <TouchableOpacity
            style={styles.row}
            onPress={handleEnableNotifications}
            disabled={busy || registered}
            activeOpacity={0.7}
          >
            <View style={styles.rowIcon}>
              <MaterialCommunityIcons
                name={registered ? 'bell-check' : 'bell-outline'}
                size={20}
                color={registered ? colors.success : colors.primary}
              />
            </View>
            <View style={styles.rowBody}>
              <AppText variant="bodyMd" color={colors.onSurface}>
                {registered ? 'Уведомления включены' : 'Получать уведомления'}
              </AppText>
              <AppText variant="bodySm" color={colors.onSurfaceVariant}>
                {registered
                  ? 'Токен устройства сохранён'
                  : IS_EXPO_GO
                  ? 'Требуется собранное приложение (APK / Dev Build)'
                  : 'Нажмите, чтобы включить push-уведомления'}
              </AppText>
            </View>
            {busy ? <Spinner size="small" /> : null}
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <AppText variant="labelMd" color={colors.onSurfaceVariant} style={styles.sectionTitle}>
            О приложении
          </AppText>

          <TouchableOpacity
            style={styles.row}
            onPress={() => void handleCheckUpdate()}
            disabled={checkingUpdate}
            activeOpacity={0.7}
          >
            <View style={styles.rowIcon}>
              <MaterialCommunityIcons name="cloud-download-outline" size={20} color={colors.primary} />
            </View>
            <View style={styles.rowBody}>
              <AppText variant="bodyMd" color={colors.onSurface}>
                Проверить обновления
              </AppText>
              <AppText variant="bodySm" color={colors.onSurfaceVariant}>
                Текущая версия: v{APP_VERSION}
              </AppText>
            </View>
            {checkingUpdate ? (
              <Spinner size="small" />
            ) : (
              <MaterialCommunityIcons name="chevron-right" size={20} color={colors.onSurfaceVariant} />
            )}
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.8}>
          <MaterialCommunityIcons name="logout" size={20} color={colors.onError} />
          <AppText variant="labelLg" color={colors.onError}>
            Выйти из аккаунта
          </AppText>
        </TouchableOpacity>
      </ScrollView>

      <UpdateModal
        visible={updateModalOpen}
        currentVersion={APP_VERSION}
        updateInfo={availableUpdate}
        isExpoGo={IS_EXPO_GO}
        onClose={() => setUpdateModalOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    paddingHorizontal: spacing.marginMobile,
    paddingVertical: spacing.md,
  },
  content: {
    padding: spacing.marginMobile,
    paddingTop: 0,
    gap: spacing.lg,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceCard,
    ...shadow.card,
  },
  profileBody: { flex: 1, minWidth: 0 },
  section: {},
  sectionTitle: {
    marginBottom: spacing.xs,
    paddingHorizontal: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: touchTargetMin,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceCard,
    ...shadow.card,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: { flex: 1, minWidth: 0 },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 48,
    borderRadius: radius.md,
    backgroundColor: colors.error,
    paddingHorizontal: spacing.lg,
  },
});