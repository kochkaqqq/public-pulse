import { MobileQueryProvider } from '../src/data/QueryProvider';
import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../src/store/auth';
import { ToastProvider } from '../src/components/ToastProvider';
import { ScreenLoader } from '../src/components/Loading';
import { useInterFonts } from '../src/theme/fonts';
import { colors } from '../src/theme/tokens';
import { setupNotificationChannels } from '../src/utils/notifications';

import { ReportQueueProvider } from '../src/contexts/ReportQueueContext';
import { ReportQueueBanner } from '../src/components/ReportQueueBanner';
import { ReportQueueSheet } from '../src/components/ReportQueueSheet';
import { ChatProvider } from '../src/chat/ChatProvider';
import { PushProvider } from '../src/chat/PushProvider';

export default function RootLayout() {
  const [fontsLoaded] = useInterFonts();

  useEffect(() => {
    void setupNotificationChannels();
  }, []);

  if (!fontsLoaded) {
    return <ScreenLoader label="Загрузка шрифтов…" />;
  }

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <MobileQueryProvider>
          <ToastProvider>
            <ChatProvider><PushProvider>
            <ReportQueueProvider>
              <RootNavigator />
              <ReportQueueBanner />
              <ReportQueueSheet />
              <StatusBar style="dark" />
            </ReportQueueProvider>
            </PushProvider></ChatProvider>
          </ToastProvider>
        </MobileQueryProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

function RootNavigator() {
  const { status } = useAuth();

  if (status === 'loading') {
    return <ScreenLoader label="Загрузка…" />;
  }

  const isSignedIn = status === 'signedIn';

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Protected guard={isSignedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="client/[id]" />
        <Stack.Screen name="request/[id]" />
        <Stack.Screen name="experience/[id]" />
        <Stack.Screen name="chat/[id]" />
      </Stack.Protected>
      <Stack.Protected guard={!isSignedIn}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  );
}
