import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { reportsApi } from '../../api'
import type { MediaFile } from '../../api'
import { downloadMediaFile } from '../../utils/fileDownload'
import toast from 'react-hot-toast'

function FileIcon() {
  return (
    <div style={{
      width: 80, height: 80, display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'var(--accent-bg)', borderRadius: 8, flexShrink: 0,
    }}>
      <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="12" y1="18" x2="12" y2="12" />
        <line x1="9" y1="15" x2="15" y2="15" />
      </svg>
    </div>
  )
}

interface MediaFilePreviewProps {
  file: MediaFile
  showDownloadButton?: boolean
}

export function MediaFilePreview({ file, showDownloadButton = true }: MediaFilePreviewProps) {
  const [previewError, setPreviewError] = useState(false)
  const retried = useRef(false)
  const [downloading, setDownloading] = useState(false)

  const displayName = file.description || file.name

  const key = file.fileLink || file.name
  const mediaQuery = useQuery({
    queryKey: ['mediaUrl', key],
    queryFn: ({ signal }) => reportsApi.getMediaPresignedDownloadUrl(key, signal),
    staleTime: 60_000,
    gcTime: 60_000,
  })
  const url = mediaQuery.data?.downloadUrl ?? null
  const loading = mediaQuery.isPending
  const error = mediaQuery.isError || previewError
  useEffect(() => { setPreviewError(false); retried.current = false }, [key])
  const setError = () => {
    if (retried.current) { setPreviewError(true); return }
    retried.current = true
    void mediaQuery.refetch().then(result => { if (result.isError) setPreviewError(true) })
  }

  const handleDownload = async (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDownloading(true)
    try {
      await downloadMediaFile(file)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Ошибка скачивания файла')
    } finally {
      setDownloading(false)
    }
  }

  const renderDownloadBtn = () => {
    if (!showDownloadButton) return null
    return (
      <button
        type="button"
        title="Скачать файл"
        onClick={handleDownload}
        disabled={downloading}
        style={{
          position: 'absolute',
          bottom: 6,
          right: 6,
          background: 'rgba(0, 0, 0, 0.65)',
          color: '#ffffff',
          border: 'none',
          borderRadius: '50%',
          width: 26,
          height: 26,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: downloading ? 'wait' : 'pointer',
          padding: 0,
          transition: 'background 0.2s',
          zIndex: 2,
        }}
        onMouseEnter={e => (e.currentTarget.style.background = 'rgba(0, 0, 0, 0.85)')}
        onMouseLeave={e => (e.currentTarget.style.background = 'rgba(0, 0, 0, 0.65)')}
      >
        {downloading ? (
          <span style={{ fontSize: 11 }}>⏳</span>
        ) : (
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
        )}
      </button>
    )
  }

  const isImage = file.mimeType.startsWith('image/')
  const isVideo = file.mimeType.startsWith('video/')

  if (loading) {
    return (
      <div style={{
        width: isImage || isVideo ? 160 : 80, height: isImage || isVideo ? 120 : 80,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'var(--accent-bg)', borderRadius: 8, fontSize: '0.75rem', color: 'var(--text-secondary)',
      }}>
        Загрузка...
      </div>
    )
  }

  if (error || !url) {
    return <FileIcon />
  }

  if (isImage) {
    return (
      <div style={{ position: 'relative', display: 'inline-block', lineHeight: 0, borderRadius: 8, overflow: 'hidden' }}>
        <a href={url} target="_blank" rel="noopener noreferrer" title={displayName}
          style={{ display: 'inline-block', lineHeight: 0 }}>
          <img src={url} alt={displayName}
            style={{ width: 160, height: 120, objectFit: 'cover', borderRadius: 8, display: 'block' }}
            onError={() => setError()} />
        </a>
        {renderDownloadBtn()}
      </div>
    )
  }

  if (isVideo) {
    return (
      <div style={{ position: 'relative', borderRadius: 8, overflow: 'hidden', width: 240 }}>
        <video src={url} controls style={{ width: '100%', maxHeight: 160, display: 'block', borderRadius: 8 }}
          onError={() => setError()} />
        {renderDownloadBtn()}
      </div>
    )
  }

  return (
    <div style={{ position: 'relative', display: 'inline-block' }}>
      <a href={url} target="_blank" rel="noopener noreferrer" title={displayName}
        style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, textDecoration: 'none', cursor: 'pointer' }}>
        <FileIcon />
        <span style={{ fontSize: '0.75rem', color: 'var(--accent)', maxWidth: 80, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: 'center' }}>
          {displayName}
        </span>
      </a>
      {renderDownloadBtn()}
    </div>
  )
}
