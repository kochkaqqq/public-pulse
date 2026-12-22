import { useChatWindow } from '../chat/useChatWindow';
import { useVideoPlayer, VideoView } from 'expo-video';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { reportsApi } from '../api/reports';
import { openExternalFile } from '../utils/openExternal';
import { buildName, mediaKind, type MediaEntry } from '../utils/media';
import { colors } from '../theme/tokens';

export interface MediaViewerProps {
  visible: boolean;
  items: MediaEntry[];
  initialIndex?: number;
  onClose: () => void;
}

export function MediaViewer({ visible, items, initialIndex = 0, onClose }: MediaViewerProps) {
  useChatWindow(visible, onClose);
  const { width, height } = useWindowDimensions();
  const [index, setIndex] = useState(initialIndex);

  useEffect(() => {
    if (visible) setIndex(Math.min(Math.max(initialIndex, 0), Math.max(items.length - 1, 0)));
  }, [visible, initialIndex, items.length]);

  const onMomentumEnd = (e: { nativeEvent: { contentOffset: { x: number } } }) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    setIndex(Math.min(Math.max(i, 0), items.length - 1));
  };

  const renderItem = useCallback(
    ({ item, index: i }: { item: MediaEntry; index: number }) => (
      <View style={{ width, height }}>
        <RemotePage entry={item} active={i === index} />
      </View>
    ),
    [width, height, index],
  );

  const current = items[Math.min(index, items.length - 1)];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
          <View style={styles.header}>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={styles.headerBtn}>
              <MaterialCommunityIcons name="close" size={26} color={colors.onPrimary} />
            </TouchableOpacity>
            <Text style={styles.title} numberOfLines={1}>
              {current ? buildName(current.name) : ''}
            </Text>
            <Text style={styles.counter}>
              {index + 1} / {items.length}
            </Text>
          </View>

          {items.length > 0 ? (
            <FlatList
              data={items}
              keyExtractor={(item, i) => item.key || String(i)}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              renderItem={renderItem}
              onMomentumScrollEnd={onMomentumEnd}
              getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
              initialScrollIndex={Math.min(initialIndex, items.length - 1)}
            />
          ) : (
            <View style={styles.center}>
              <ActivityIndicator color={colors.onPrimary} />
            </View>
          )}
        </SafeAreaView>
      </View>
    </Modal>
  );
}

function RemotePage({ entry, active }: { entry: MediaEntry; active: boolean }) {
  const kind = mediaKind(entry.mimeType, entry.name);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setUrl(null);
    setFailed(false);
    if (kind !== 'image' && kind !== 'video') return;
    reportsApi
      .getPresignedDownloadUrl(entry.key)
      .then((res) => !cancelled && setUrl(res.DownloadUrl))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry.key, kind]);

  if (failed) {
    return (
      <View style={styles.center}>
        <MaterialCommunityIcons name="alert-circle-outline" size={36} color={colors.onPrimary} />
        <Text style={styles.subtle}>Не удалось загрузить файл</Text>
      </View>
    );
  }

  if (kind === 'image') {
    if (!url) return <Loader />;
    return <Image source={{ uri: url }} style={StyleSheet.absoluteFill} resizeMode="contain" />;
  }

  if (kind === 'video') {
    if (!url || !active) return <Loader />;
    return <VideoPage url={url} />;
  }

  // other — non viewable file
  const open = () => openExternalFile({ fileName: entry.key, name: entry.name, mimeType: entry.mimeType }).catch(() => {});
  return (
    <View style={styles.center}>
      <MaterialCommunityIcons name="file-document-outline" size={48} color={colors.onPrimary} />
      <Text style={styles.subtle}>{buildName(entry.name)}</Text>
      <TouchableOpacity style={styles.openBtn} activeOpacity={0.85} onPress={open}>
        <MaterialCommunityIcons name="open-in-new" size={18} color={colors.primary} />
        <Text style={styles.openBtnText}>Открыть</Text>
      </TouchableOpacity>
    </View>
  );
}

function VideoPage({ url }: { url: string }) {
  const player = useVideoPlayer(url, (p) => {
    p.loop = false;
  });

  useEffect(() => {
    player.play();
  }, [player]);

  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls />;
}

function Loader() {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.onPrimary} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  headerBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    color: colors.onPrimary,
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
    paddingHorizontal: 8,
  },
  counter: { color: 'rgba(255,255,255,0.7)', fontSize: 13, minWidth: 48, textAlign: 'center' },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  subtle: { color: 'rgba(255,255,255,0.75)', fontSize: 14, textAlign: 'center' },
  file: { color: colors.onPrimary, fontSize: 14, textAlign: 'center' },
  openBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surfaceCard,
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 12,
    marginTop: 8,
  },
  openBtnText: { color: colors.primary, fontSize: 15, fontWeight: '600' },
});