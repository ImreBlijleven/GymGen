'use client'

import { forwardRef, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent hover:bg-accent-hover text-on-accent font-semibold',
  secondary: 'bg-surface-2 hover:bg-line text-fg font-medium',
  ghost: 'text-muted hover:text-fg font-medium',
  danger: 'bg-danger/15 hover:bg-danger/25 text-danger font-semibold',
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: 'md' | 'lg'
}

/** Text button. Every size clears the 44px touch-target minimum. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', className = '', type = 'button', ...rest },
  ref,
) {
  const sizing = size === 'lg' ? 'min-h-14 px-5 text-lg rounded-2xl' : 'min-h-12 px-4 text-base rounded-xl'
  return (
    <button
      ref={ref}
      type={type}
      className={`inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100 ${sizing} ${VARIANTS[variant]} ${className}`}
      {...rest}
    />
  )
})

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string
  children: ReactNode
}

/** Square 44px icon-only button; `label` becomes the accessible name and tooltip. */
export function IconButton({ label, children, className = '', type = 'button', ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`shrink-0 inline-flex items-center justify-center w-12 h-12 sm:w-11 sm:h-11 rounded-xl text-muted hover:text-fg hover:bg-surface-2 transition-colors disabled:opacity-40 ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}

export function Spinner({ size = 32, label = 'Loading' }: { size?: number; label?: string }) {
  return (
    <span role="status" className="inline-flex">
      <span
        className="rounded-full border-2 border-accent border-t-transparent animate-spin motion-reduce:animate-none motion-reduce:border-t-accent/40"
        style={{ width: size, height: size }}
      />
      <span className="sr-only">{label}</span>
    </span>
  )
}

/** True only once `active` has lasted `ms`: fast loads never flash a placeholder. */
export function useDelayed(active: boolean, ms = 300) {
  const [shown, setShown] = useState(false)
  useEffect(() => {
    if (!active) return
    const t = setTimeout(() => setShown(true), ms)
    return () => { clearTimeout(t); setShown(false) }
  }, [active, ms])
  return active && shown
}

/** Skeleton block. Sized by the caller so it occupies exactly the space of the real content. */
export function Skel({ className = '' }: { className?: string }) {
  return <span aria-hidden className={`block rounded-md bg-surface-2 animate-pulse motion-reduce:animate-none ${className}`} />
}

export function PageSpinner() {
  return (
    <div className="flex-1 flex items-center justify-center">
      <Spinner />
    </div>
  )
}

/** Inline error that names the problem and offers the way back. */
export function ErrorNote({ message, onRetry, retryLabel = 'Try again' }: { message: string; onRetry?: () => void; retryLabel?: string }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl border border-danger/40 bg-danger/10 p-3 mb-4">
      <AlertTriangle size={18} className="text-danger shrink-0 mt-0.5" aria-hidden />
      <p className="flex-1 text-sm text-fg">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 -my-2 -mr-1 min-h-12 sm:min-h-11 px-3 inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:text-accent-hover"
        >
          <RotateCcw size={14} aria-hidden />
          {retryLabel}
        </button>
      )}
    </div>
  )
}

const STAGES = ['Reading your profile…', 'Picking exercises…', 'Balancing sets and rest…', 'Almost there…']

/** Full-screen wait for an LLM generation (usually 10–20 s): shows progress in stages instead of a bare spinner. */
export function GeneratingScreen({ title }: { title: string }) {
  const [stage, setStage] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setStage(s => Math.min(s + 1, STAGES.length - 1)), 4000)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="flex-1 flex flex-col items-center justify-center gap-5 px-6 text-center">
      <Spinner size={40} label={title} />
      <div>
        <p className="font-display text-3xl font-extrabold uppercase tracking-wide text-fg">{title}</p>
        <p className="text-muted text-sm mt-2" aria-live="polite">{STAGES[stage]}</p>
        <p className="text-muted text-xs mt-1">Usually takes 10–20 seconds</p>
      </div>
    </div>
  )
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Modal focus: keeps Tab inside the dialog, closes on Escape (when given),
 * and on close returns focus to the control that opened it.
 */
export function useDialogFocus(ref: React.RefObject<HTMLElement | null>, onEscape?: () => void) {
  const escape = useRef(onEscape)
  useEffect(() => { escape.current = onEscape })
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && escape.current) { e.preventDefault(); escape.current() }
      if (e.key !== 'Tab' || !ref.current) return
      const items = Array.from(ref.current.querySelectorAll<HTMLElement>(FOCUSABLE))
      if (items.length === 0) return
      const first = items[0], last = items[items.length - 1]
      const active = document.activeElement
      if (e.shiftKey && (active === first || !ref.current.contains(active))) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && (active === last || !ref.current.contains(active))) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      if (opener && opener.isConnected) opener.focus()
    }
  }, [ref])
}

/** Bottom sheet dialog for a decision that must not happen by accident. */
export function ConfirmSheet({
  title,
  body,
  confirmLabel,
  cancelLabel = 'Cancel',
  destructive,
  onConfirm,
  onCancel,
}: {
  title: string
  body?: string
  confirmLabel: string
  cancelLabel?: string
  destructive?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)
  useDialogFocus(sheetRef, onCancel)
  useEffect(() => { cancelRef.current?.focus() }, [])

  // Swipe down to dismiss: the sheet follows the finger and closes on distance or a quick flick
  const [dragY, setDragY] = useState(0)
  const [dragging, setDragging] = useState(false)
  const drag = useRef<{ y: number; t: number } | null>(null)
  function onPointerDown(e: React.PointerEvent) {
    if (e.pointerType === 'mouse' || (e.target as HTMLElement).closest('button')) return
    drag.current = { y: e.clientY, t: performance.now() }
    setDragging(true)
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function onPointerMove(e: React.PointerEvent) {
    if (drag.current) setDragY(Math.max(0, e.clientY - drag.current.y))
  }
  function onPointerUp(e: React.PointerEvent) {
    if (!drag.current) return
    const dy = e.clientY - drag.current.y
    const velocity = dy / Math.max(1, performance.now() - drag.current.t)
    drag.current = null
    setDragging(false)
    if (dy > 120 || velocity > 0.6) onCancel()
    else setDragY(0)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 px-4 pb-safe" onClick={onCancel}>
      <div
        ref={sheetRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby={body ? 'confirm-body' : undefined}
        className={`w-full max-w-lg rounded-3xl border border-line bg-surface px-6 pb-6 pt-3 flex flex-col gap-3 touch-none ${dragging ? '' : 'transition-transform duration-(--duration-base) ease-(--ease-out-snappy)'}`}
        style={{ transform: dragY ? `translateY(${dragY}px)` : undefined }}
        onClick={e => e.stopPropagation()}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { drag.current = null; setDragging(false); setDragY(0) }}
      >
        <span className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-line-strong" aria-hidden />
        <h2 id="confirm-title" className="font-display text-2xl font-extrabold uppercase tracking-wide text-fg">{title}</h2>
        {body && <p id="confirm-body" className="text-muted text-sm mb-2">{body}</p>}
        <Button variant={destructive ? 'danger' : 'primary'} onClick={onConfirm}>{confirmLabel}</Button>
        <Button ref={cancelRef} variant="secondary" onClick={onCancel}>{cancelLabel}</Button>
      </div>
    </div>
  )
}
