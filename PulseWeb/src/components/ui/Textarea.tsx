import { useEffect, useRef, useCallback } from 'react'
import type { TextareaHTMLAttributes } from 'react'
import './Textarea.css'

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  minRows?: number
}

export default function Textarea({ minRows = 2, className, onInput, ...props }: TextareaProps) {
  const ref = useRef<HTMLTextAreaElement>(null)

  const resize = useCallback(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [])

  useEffect(() => { resize() }, [resize, props.value])

  const cls = ['ui-textarea', className || ''].filter(Boolean).join(' ')

  return (
    <textarea
      ref={ref}
      className={cls}
      rows={minRows}
      onInput={(e) => { resize(); onInput?.(e) }}
      {...props}
    />
  )
}
