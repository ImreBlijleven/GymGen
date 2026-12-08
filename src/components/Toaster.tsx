'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { CheckCircle2, AlertTriangle, X } from 'lucide-react'

interface Toast {
  id: number
  message: string
  tone: 'info' | 'error'
  action?: { label: string; onClick: () => void }
}

interface ToastApi {
  show: (message: string, opts?: { tone?: Toast['tone']; action?: Toast['action']; durationMs?: number }) => void
}

const ToastContext = createContext<ToastApi>({ show: () => {} })

export function useToast() {
  return useContext(ToastContext)
}

export function Toaster({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const nextId = useRef(1)

  const dismiss = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    setToast(null)
  }, [])

  const show = useCallback<ToastApi['show']>((message, opts = {}) => {
    if (timer.current) clearTimeout(timer.current)
    // Errors stay until dismissed: the user may still need to act on them
    const tone = opts.tone ?? 'info'
    const ms = opts.durationMs ?? (tone === 'error' ? null : opts.action ? 8000 : 4000)
    setToast({ id: nextId.current++, message, tone, action: opts.action })
    if (ms !== null) timer.current = setTimeout(() => setToast(null), ms)
  }, [])

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      <div className="fixed inset-x-0 bottom-0 z-[60] flex justify-center px-4 pointer-events-none" style={{ paddingBottom: 'calc(6rem + var(--safe-bottom))' }}>
        <div role="status" aria-live="polite" className="w-full max-w-lg">
          {toast && (
            <div
              key={toast.id}
              className="rest-pop pointer-events-auto flex items-center gap-3 rounded-2xl border border-line-strong bg-surface-2 pl-4 pr-1 py-1 shadow-[0_8px_24px_rgba(0,0,0,0.5)]"
            >
              {toast.tone === 'error'
                ? <AlertTriangle size={18} className="text-danger shrink-0" aria-hidden />
                : <CheckCircle2 size={18} className="text-accent shrink-0" aria-hidden />}
              <p className="flex-1 text-sm text-fg py-2.5">{toast.message}</p>
              {toast.action && (
                <button
                  type="button"
                  onClick={() => { toast.action!.onClick(); dismiss() }}
                  className="min-h-12 sm:min-h-11 px-3 text-sm font-semibold text-accent hover:text-accent-hover"
                >
                  {toast.action.label}
                </button>
              )}
              <button type="button" onClick={dismiss} aria-label="Dismiss" className="w-12 h-12 sm:w-11 sm:h-11 inline-flex items-center justify-center text-muted hover:text-fg">
                <X size={16} aria-hidden />
              </button>
            </div>
          )}
        </div>
      </div>
    </ToastContext.Provider>
  )
}
