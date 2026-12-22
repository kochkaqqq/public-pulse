import React, { useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, radius, spacing, shadow } from '../theme/tokens';

/**
 * Максимальная высота развёрнутого тела карточки.
 * Поставьте 0, чтобы тело растягивалось на всю доступную высоту страницы.
 * Поставьте null, чтобы показывать содержимое полностью без скролла.
 */
const INFO_BODY_MAX_HEIGHT: number | null = 280;

export interface CollapsibleInfoCardProps {
  /** Компактная шапка, видна всегда (короткая). */
  header: React.ReactNode;
  /** Подробности — видны после тапа по шапке. */
  body: React.ReactNode;
  /** Дополнительные стили к самой карточке (например, отступы страницы). */
  style?: View['props']['style'];
  /** Виден ли блок по умолчанию. */
  defaultExpanded?: boolean;
  /** Переопределение максимальной высоты тела (см. INFO_BODY_MAX_HEIGHT). */
  bodyMaxHeight?: number | null;
}

/**
 * Сворачиваемая карточка инфо-блока: по умолчанию свёрнута, чтобы список
 * под ней получал максимум места. Тело ограничено по высоте и скроллится.
 * Для переключения «скролл / полный размер» достаточно изменить
 * INFO_BODY_MAX_HEIGHT (null — без ограничения).
 */
export function CollapsibleInfoCard({
  header,
  body,
  style,
  defaultExpanded = false,
  bodyMaxHeight,
}: CollapsibleInfoCardProps) {
  const [open, setOpen] = useState(defaultExpanded);
  const maxHeight = bodyMaxHeight ?? INFO_BODY_MAX_HEIGHT;

  return (
    <View style={[styles.card, style]}>
      <TouchableOpacity style={styles.headerRow} onPress={() => setOpen((v) => !v)} activeOpacity={0.7}>
        <View style={styles.headerContent}>{header}</View>
        <MaterialCommunityIcons
          name={open ? 'chevron-up' : 'chevron-down'}
          size={24}
          color={colors.onSurfaceVariant}
        />
      </TouchableOpacity>

      {open ? (
        maxHeight != null ? (
          <ScrollView style={{ maxHeight }} nestedScrollEnabled>
            {body}
          </ScrollView>
        ) : (
          body
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceCard,
    ...shadow.card,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerContent: { flex: 1, minWidth: 0 },
});