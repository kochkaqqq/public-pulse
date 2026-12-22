import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { AppText } from './AppText';
import { reportsApi } from '../api/reports';
import { buildName, mediaKind } from '../utils/media';
import { colors, radius } from '../theme/tokens';

export interface MediaThumbProps {
  /** S3 key / fileLink of the stored media (used to fetch a presigned URL). */
  fileName: string;
  mimeType?: string;
  removable?: boolean;
  /** Called on tap of the body (respects removable: if removable, tap only from the X button). */
  onPress?: () => void;
  onRemove?: () => void;
}

export function MediaThumb({ fileName, mimeType, removable, onPress, onRemove }: MediaThumbProps) {
  const kind = mediaKind(mimeType, fileName);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (kind !== 'image' && kind !== 'video') return;
    let cancelled = false;
    reportsApi
      .getPresignedDownloadUrl(fileName)
      .then((res) => !cancelled && setUrl(res.DownloadUrl))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileName, kind]);

  const canPreview = kind === 'image' || kind === 'video';
  const showFallback = !canPreview || failed || url === null;

  const body = (
    <View style={styles.wrap}>
      {showFallback ? (
        <View style={[styles.thumb, styles.fallback]}>
          <MaterialCommunityIcons
            name={kind === 'video' ? 'filmstrip' : 'file-document-outline'}
            size={22}
            color={colors.onSurfaceVariant}
          />
          <AppText variant="caption" color={colors.onSurfaceVariant} numberOfLines={1} style={styles.fileName}>
            {buildName(fileName)}
          </AppText>
        </View>
      ) : (
        <Image source={{ uri: url }} style={styles.thumb} resizeMode="cover" />
      )}

      {kind === 'video' && canPreview && (
        <View style={styles.playBadge} pointerEvents="none">
          <MaterialCommunityIcons name="play" size={20} color={colors.onPrimary} />
        </View>
      )}
    </View>
  );

  if (removable) {
    return (
      <View style={styles.relative}>
        {body}
        <TouchableOpacity style={styles.removeBtn} onPress={onRemove} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
          <MaterialCommunityIcons name="close-circle" size={20} color={colors.error} />
        </TouchableOpacity>
      </View>
    );
  }

  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.8}>
        {body}
      </TouchableOpacity>
    );
  }

  return body;
}

const styles = StyleSheet.create({
  relative: { position: 'relative' },
  wrap: { position: 'relative' },
  thumb: {
    width: 88,
    height: 88,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: colors.border,
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  fileName: { marginTop: 4, maxWidth: 76 },
  playBadge: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    marginLeft: -16,
    marginTop: -16,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeBtn: {
    position: 'absolute',
    top: -6,
    right: -6,
    backgroundColor: colors.surfaceCard,
    borderRadius: 10,
    padding: 2,
    borderWidth: 1,
    borderColor: colors.border,
  },
});