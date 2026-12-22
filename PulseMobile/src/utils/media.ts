export type MediaKind = 'image' | 'video' | 'other';

export interface MediaEntry {
  /** Stable id / S3 key (fileName or FileLink). */
  key: string;
  /** Display name. */
  name: string;
  /** MIME type when known. */
  mimeType?: string;
}

const IMAGE_EXT = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'heif', 'bmp', 'svg']);
const VIDEO_EXT = new Set(['mp4', 'mov', 'm4v', 'webm', 'mkv', 'avi', '3gp', 'ogv']);

function extensionOf(name?: string): string {
  if (!name) return '';
  const base = name.split('?')[0];
  const idx = base.lastIndexOf('.');
  return idx >= 0 ? base.slice(idx + 1).toLowerCase() : '';
}

/** Читает тип медиа по MIME, с фолбэком на расширение имени. */
export function mediaKind(mimeType?: string, name?: string): MediaKind {
  const mime = mimeType?.toLowerCase() ?? '';
  const ext = extensionOf(name);
  if (mime.startsWith('video/') || VIDEO_EXT.has(ext)) return 'video';
  if (mime.startsWith('image/') || IMAGE_EXT.has(ext)) return 'image';
  return 'other';
}

export function buildName(key?: string, fallback = 'Файл'): string {
  if (!key) return fallback;
  return key.split('/').pop()?.split('?')[0] || fallback;
}

/** Best-effort MIME из расширения (для файлов, где MIME не отдаётся напрямую). */
export function mimeFromExtension(ext?: string): string | undefined {
  const e = ext?.replace(/^\./, '').toLowerCase() ?? '';
  if (IMAGE_EXT.has(e)) return `image/${e}`;
  if (VIDEO_EXT.has(e)) return `video/${e}`;
  return undefined;
}