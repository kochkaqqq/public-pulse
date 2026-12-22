import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { activeChatId, hasChatOverlay } from '../chat/navigation';
import { AppState } from 'react-native';

export const IS_EXPO_GO =
  Constants.appOwnership === 'expo' ||
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

export function getNotificationsModule() {
  if (IS_EXPO_GO) {
    return null;
  }
  try {
    return require('expo-notifications') as typeof import('expo-notifications');
  } catch {
    return null;
  }
}

/**
 * Configure foreground notification behavior and default Android channel.
 * Call during app startup.
 */
export async function setupNotificationChannels(): Promise<void> {
  const Notifications = getNotificationsModule();
  if (!Notifications) return;

  try {
    Notifications.setNotificationHandler({
      handleNotification: async notification => ({
        shouldShowBanner: !(AppState.currentState === 'active' && activeChatId && !hasChatOverlay() && notification.request.content.data?.chatId === activeChatId),
        shouldShowList: true,
        shouldPlaySound: !(AppState.currentState === 'active' && activeChatId && !hasChatOverlay() && notification.request.content.data?.chatId === activeChatId),
        shouldSetBadge: false,
      }),
    });

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#2563EB',
      });
    }
  } catch (err) {
    console.warn('[notifications] Failed to setup notification channels:', err);
  }
}
