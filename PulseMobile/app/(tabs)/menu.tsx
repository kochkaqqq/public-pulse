import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, type Href } from 'expo-router';
import { AppText } from '../../src/components/AppText';
import { ActionRow } from '../../src/components/ActionRow';
import { colors, spacing } from '../../src/theme/tokens';

const items = [
  ['План', '/', 'calendar-today'],
  ['Чаты', '/chats', 'chat-outline'],
  ['Отчёты', '/reports', 'chart-box-outline'],
  ['Клиенты', '/clients', 'account-group-outline'],
  ['Заявки', '/requests', 'clipboard-alert-outline'],
  ['Настройки', '/settings', 'cog-outline'],
] as const;

export default function Menu() {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <AppText variant="headlineLg" accessibilityRole="header">Меню</AppText>
        <View style={styles.items}>
          {items.map(([title, path, icon]) => (
            <ActionRow key={path} title={title} icon={icon} onPress={() => router.navigate(path as Href)} />
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.lg },
  items: { gap: spacing.sm },
});
