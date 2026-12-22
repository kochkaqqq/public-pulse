import { useFetch } from '../hooks/useFetch';
import React, { useEffect, useState } from 'react';
import {
  FlatList,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { clientsApi } from '../api/clients';
import { useToast } from './ToastProvider';
import { AppText } from './AppText';
import { BottomSheet } from './BottomSheet';
import { Monogram } from './Monogram';
import { Spinner } from './Loading';
import { colors, touchTargetMin } from '../theme/tokens';
import type { ClientSelectionDTO } from '../api/types';

export interface ClientPickerModalProps {
  visible: boolean;
  onClose: () => void;
  /** Currently selected client id, or null when "All clients". */
  value: number | null;
  onChange: (id: number | null, name?: string) => void;
}

export function ClientPickerModal({
  visible,
  onClose,
  value,
  onChange,
}: ClientPickerModalProps) {
  const toast = useToast();
  const { data, loading, error } = useFetch(
    signal => clientsApi.getSelectionList(signal), ['clients', 'selection'], visible,
  );
  const clients = data ?? [];
  const [selected, setSelected] = useState<number | null>(value);

  useEffect(() => {
    if (visible) {
      setSelected(value);

    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  useEffect(() => {
    if (visible && error) toast.error('Ошибка', error);
  }, [visible, error]);

  const confirm = () => {
    onChange(selected, clients.find((c) => c.ClientId === selected)?.Name);
  };

  const renderRow = (entry: { item: ClientSelectionDTO }) => {
    const active = selected === entry.item.ClientId;
    return (
      <TouchableOpacity
        style={[styles.row, active && styles.rowActive]}
        activeOpacity={0.7}
        onPress={() => setSelected(entry.item.ClientId)}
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
    <BottomSheet visible={visible} title="Выбор клиента" onClose={onClose}>
      <TouchableOpacity
        style={[styles.row, allSelected && styles.rowActive]}
        activeOpacity={0.7}
        onPress={() => setSelected(null)}
      >
        <View style={styles.allBadge}>
          <MaterialCommunityIcons name="account-group" size={16} color={colors.onPrimary} />
        </View>
        <AppText style={styles.rowLabel} weight={allSelected ? 'semibold' : 'regular'}>
          Все клиенты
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
          data={clients}
          keyExtractor={(c) => String(c.ClientId)}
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
