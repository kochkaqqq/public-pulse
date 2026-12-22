import React from 'react';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors } from '../../src/theme/tokens';
import { fontFamily } from '../../src/theme/fonts';

const icons: Record<string, keyof typeof MaterialCommunityIcons.glyphMap> = {
  index: 'calendar-today',
  chats: 'chat-outline',
  reports: 'chart-box-outline',
  menu: 'menu',
  clients: 'account-group',
  requests: 'clipboard-alert-outline',
  settings: 'cog-outline',
};

const labels: Record<string, string> = {
  index: 'План',
  chats: 'Чаты',
  menu: 'Меню',
  clients: 'Клиенты',
  requests: 'Заявки',
  reports: 'Отчёты',
  settings: 'Настройки',
};

export default function TabsLayout() {
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.onSurfaceVariant,
        tabBarStyle: {
          backgroundColor: colors.surfaceCard,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 62 + insets.bottom,
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, 4),
        },
        tabBarLabelStyle: {
          fontFamily: fontFamily.medium,
          fontSize: 12,
          lineHeight: 16,
        },
      }}
    >
      {(Object.keys(icons) as Array<keyof typeof icons>).map((name) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            href: ['clients','requests','settings'].includes(name) ? null : undefined,
            title: labels[name],
            tabBarIcon: ({ focused, color }) => (
              <MaterialCommunityIcons
                name={icons[name]}
                size={focused ? 26 : 24}
                color={color}
              />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
