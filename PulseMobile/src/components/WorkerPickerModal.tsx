import { useWorkersSelection } from '../hooks/useWorkersSelection';
import React, { useEffect, useState } from 'react';
import {
  FlatList,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useToast } from './ToastProvider';
import { AppText } from './AppText';
import { BottomSheet } from './BottomSheet';
import { Monogram } from './Monogram';
import { Spinner } from './Loading';
import { colors, touchTargetMin } from '../theme/tokens';
import type { WorkerDTO } from '../api/types';

export interface WorkerPickerModalProps {
  visible: boolean;
  onClose: () => void;
  /** Currently selected worker id, or null when "All workers". */
  value: number | null;
  onChange: (id: number | null, name?: string) => void;
  /** Called once when the sheet opens (with the selected worker's name). */
  onOpened?: (name?: string) => void;
}

export function WorkerPickerModal({
  visible,
  onClose,
  value,
  onChange,
  onOpened,
}: WorkerPickerModalProps) {
  const toast = useToast();
  const { data, loading, error } = useWorkersSelection(visible);
  const workers = data ?? [];
  const [selected, setSelected] = useState<number | null>(value);

  useEffect(() => {
    if (visible) {
      setSelected(value);
      onOpened?.(workers.find((w) => w.Id === value)?.Name);

    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  useEffect(() => {
    if (visible && error) toast.error('Ошибка', error);
  }, [visible, error]);

  useEffect(() => {
    if (visible && data) onOpened?.(data.find(w => w.Id === value)?.Name);
  }, [visible, data, value]);

  const confirm = () => {
    onChange(selected, workers.find((w) => w.Id === selected)?.Name);
  };

  const renderRow = (entry: { item: WorkerDTO }) => {
    const active = selected === entry.item.Id;
    return (
      <TouchableOpacity
        style={[styles.row, active && styles.rowActive]}
        activeOpacity={0.7}
        onPress={() => setSelected(entry.item.Id)}
      >
        <Monogram name={entry.item.Name} size={32} />
        <AppText variant="bodyMd" style={styles.rowLabel} weight={active ? 'semibold' : 'regular'}>
          {entry.item.Name}
        </AppText>
        <MaterialCommunityIcons
          name={active ? 'radiobox-marked' : 'radiobox-blank'}
          size={22}
          color={active ? colors.primary : colors.onSurfaceVariant}
        />
      </TouchableOpacity>
    );
  };

  const allSelected = selected === null;

  return (
    <BottomSheet visible={visible} title="Выбор сотрудника" onClose={onClose}>
      <TouchableOpacity
        style={[styles.row, allSelected && styles.rowActive]}
        activeOpacity={0.7}
        onPress={() => setSelected(null)}
      >
        <View style={styles.allBadge}>
          <MaterialCommunityIcons name="account-group" size={16} color={colors.onPrimary} />
        </View>
        <AppText variant="bodyMd" style={styles.rowLabel} weight={allSelected ? 'semibold' : 'regular'}>
          Все сотрудники
        </AppText>
        <MaterialCommunityIcons
          name={allSelected ? 'radiobox-marked' : 'radiobox-blank'}
          size={22}
          color={allSelected ? colors.primary : colors.onSurfaceVariant}
        />
      </TouchableOpacity>

      {loading ? (
        <View style={styles.loading}>
          <Spinner size="large" />
        </View>
      ) : (
        <FlatList
          data={workers}
          keyExtractor={(w) => String(w.Id)}
          renderItem={renderRow}
          keyboardShouldPersistTaps="handled"
        />
      )}

      <TouchableOpacity style={styles.applyBtn} onPress={confirm} activeOpacity={0.85}>
        <AppText variant="labelLg" color={colors.onPrimary}>
          Применить
        </AppText>
      </TouchableOpacity>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touchTargetMin,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginVertical: 2,
    gap: 12,
  },
  rowActive: { backgroundColor: colors.surfaceContainerLow },
  rowLabel: { flex: 1 },
  allBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 120 },
  applyBtn: {
    minHeight: 48,
    borderRadius: 8,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
});
