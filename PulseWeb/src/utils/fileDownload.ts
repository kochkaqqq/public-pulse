import JSZip from 'jszip'
import { reportsApi } from '../api'
import type { MediaFile } from '../api'

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'image/bmp': '.bmp',
  'image/svg+xml': '.svg',
  'image/heic': '.heic',
  'image/heif': '.heif',
  'video/mp4': '.mp4',
  'video/quicktime': '.mov',
  'video/x-msvideo': '.avi',
  'video/webm': '.webm',
  'video/3gpp': '.3gp',
  'video/mpeg': '.mpeg',
  'application/pdf': '.pdf',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.ms-excel': '.xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
  'application/zip': '.zip',
  'text/plain': '.txt',
  'audio/mpeg': '.mp3',
  'audio/wav': '.wav',
  'audio/ogg': '.ogg',
}

/**
 * Gets a file extension corresponding to a given MIME type.
 */
export function getExtensionFromMimeType(mimeType?: string): string {
  if (!mimeType) return ''
  const clean = mimeType.split(';')[0].trim().toLowerCase()
  return MIME_TO_EXT[clean] || ''
}

/**
 * Ensures the given file name has an extension, using fallback source or MIME type.
 */
export function ensureFileExtension(fileName: string, mimeType?: string, fallbackSource?: string): string {
  let cleanName = fileName.trim()
  if (!cleanName) cleanName = 'file'

  // Check if cleanName already has an extension
  const hasExt = /\.[a-zA-Z0-9]{2,5}$/.test(cleanName)
  if (hasExt) {
    return cleanName
  }

  // Check if fallbackSource has an extension
  if (fallbackSource) {
    const match = fallbackSource.match(/\.([a-zA-Z0-9]{2,5})(?:[\?#]|$)/)
    if (match && match[1]) {
      return `${cleanName}.${match[1].toLowerCase()}`
    }
  }

  // Extract extension from mimeType
  const extFromMime = getExtensionFromMimeType(mimeType)
  if (extFromMime) {
    return `${cleanName}${extFromMime}`
  }

  return cleanName
}

/**
 * Extracts a readable filename with correct extension from a MediaFile.
 */
export function getMediaFileName(file: MediaFile): string {
  const baseName = file.description?.trim() || file.name?.split('/').pop() || 'file'
  return ensureFileExtension(baseName, file.mimeType, file.fileLink || file.name)
}

/**
 * Triggers standard browser download using anchor element as a fallback.
 */
export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

/**
 * Saves a Blob with a folder/file picker dialog if supported by the browser (Chromium),
 * otherwise falls back to the default browser download mechanism.
 */
export async function saveBlobWithPicker(
  blob: Blob,
  suggestedName: string,
  mimeType?: string
): Promise<boolean> {
  const effectiveMime = mimeType || blob.type || 'application/octet-stream'
  const finalName = ensureFileExtension(suggestedName, effectiveMime)
  const extMatch = finalName.match(/\.([a-zA-Z0-9]{2,5})$/)
  const ext = extMatch ? `.${extMatch[1]}` : ''

  if ('showSaveFilePicker' in window) {
    try {
      const types = [
        {
          description: effectiveMime.startsWith('image/')
            ? 'Изображение'
            : effectiveMime.startsWith('video/')
              ? 'Видео'
              : 'Файл',
          accept: {
            [effectiveMime]: ext ? [ext] : [],
          },
        },
      ]

      const handle = await (window as any).showSaveFilePicker({
        suggestedName: finalName,
        types: ext ? types : undefined,
      })

      const writable = await handle.createWritable()
      await writable.write(blob)
      await writable.close()
      return true
    } catch (err: any) {
      if (err.name === 'AbortError') {
        // User canceled the file picker dialog
        return false
      }
      console.warn('showSaveFilePicker error, fallback to standard download', err)
      triggerDownload(blob, finalName)
      return true
    }
  }

  triggerDownload(blob, finalName)
  return true
}

/**
 * Downloads a single media file via backend proxy (to avoid S3 CORS restrictions),
 * prompting the user for destination folder/filename with proper file extension.
 */
export async function downloadMediaFile(file: MediaFile): Promise<boolean> {
  const key = file.fileLink || file.name
  let blob: Blob

  try {
    blob = await reportsApi.downloadMediaBlob(key)
  } catch (err) {
    console.error('Failed to download media file', key, err)
    throw new Error(`Не удалось скачать файл ${file.name}`)
  }

  const fileName = getMediaFileName(file)
  return saveBlobWithPicker(blob, fileName, file.mimeType || blob.type)
}

/**
 * Downloads all media files, packages them into a ZIP archive,
 * and prompts the user for the destination folder.
 */
export async function downloadAllMediaAsZip(
  files: MediaFile[],
  zipName: string,
  onProgress?: (progressText: string) => void
): Promise<boolean> {
  if (files.length === 0) return false

  const zip = new JSZip()
  const nameCounts: Record<string, number> = {}

  for (let i = 0; i < files.length; i++) {
    const file = files[i]
    if (onProgress) {
      onProgress(`Загрузка файлов (${i + 1}/${files.length})...`)
    }

    const key = file.fileLink || file.name
    try {
      const blob = await reportsApi.downloadMediaBlob(key)
      let fileName = getMediaFileName(file)

      // Handle duplicate names in the archive
      if (nameCounts[fileName] !== undefined) {
        nameCounts[fileName]++
        const parts = fileName.split('.')
        if (parts.length > 1) {
          const ext = parts.pop()
          fileName = `${parts.join('.')}_(${nameCounts[fileName]}).${ext}`
        } else {
          fileName = `${fileName}_(${nameCounts[fileName]})`
        }
      } else {
        nameCounts[fileName] = 0
      }

      zip.file(fileName, blob)
    } catch (err) {
      console.warn(`Could not add file ${key} to zip`, err)
    }
  }

  if (onProgress) {
    onProgress('Формирование ZIP-архива...')
  }

  const zipBlob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  })

  return saveBlobWithPicker(zipBlob, zipName.endsWith('.zip') ? zipName : `${zipName}.zip`, 'application/zip')
}
