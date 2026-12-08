'use client'

import { modKeyLabel } from '@/lib/client'
import { useEffect, useRef, useState } from 'react'

interface ExerciseNotesProps {
  workoutId: string
  exerciseIndex: number
  value: string | undefined
  onSaved: (notes: string | undefined) => void
  /** Open straight into edit mode (used when toggled from the overview list) */
  startEditing?: boolean
  onClose?: () => void
}

export default function ExerciseNotes({ workoutId, exerciseIndex, value, onSaved, startEditing, onClose }: ExerciseNotesProps) {
  const [editing, setEditing] = useState(!!startEditing)
  const [draft, setDraft] = useState(value ?? '')
  const [status, setStatus] = useState<'idle' | 'saving' | 'error'>('idle')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (editing) {
      const el = textareaRef.current
      el?.focus()
      el?.setSelectionRange(el.value.length, el.value.length)
    }
  }, [editing])

  function close() {
    setEditing(false)
    onClose?.()
  }

  async function save() {
    const trimmed = draft.trim()
    if (trimmed === (value ?? '')) { close(); return }
    setStatus('saving')
    try {
      const res = await fetch(`/api/workouts/${workoutId}/notes`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exercise_index: exerciseIndex, notes: trimmed }),
      })
      if (!res.ok) throw new Error()
      onSaved(trimmed || undefined)
      setStatus('idle')
      close()
    } catch {
      setStatus('error')
    }
  }

  if (editing) {
    return (
      <div className="bg-surface border border-accent/40 rounded-2xl p-4">
        <label htmlFor={`notes-${exerciseIndex}`} className="block text-sm font-semibold text-fg mb-2">My notes</label>
        <textarea
          id={`notes-${exerciseIndex}`}
          ref={textareaRef}
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); if (!e.nativeEvent.isComposing && !e.repeat) save() }
            if (e.key === 'Escape') { setDraft(value ?? ''); close() }
          }}
          maxLength={2000}
          rows={3}
          placeholder="e.g. seat height 4, use 20 kg next time, keep elbows tucked…"
          className="w-full bg-transparent text-fg text-sm leading-snug placeholder:text-muted resize-none"
        />
        <div className="flex items-center justify-end gap-1 mt-2 -mr-2 -mb-2">
          {status === 'error'
            ? <span role="alert" className="text-sm text-danger mr-auto">Couldn&apos;t save, try again</span>
            : <span className="hidden [@media(pointer:fine)]:inline text-xs text-muted mr-auto">{modKeyLabel()}+Enter saves · Esc cancels</span>}
          <button
            onClick={() => { setDraft(value ?? ''); setStatus('idle'); close() }}
            disabled={status === 'saving'}
            className="min-h-12 sm:min-h-11 px-3 text-sm text-muted hover:text-fg disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            onClick={save}
            disabled={status === 'saving'}
            className="min-h-12 sm:min-h-11 px-3 text-sm text-accent hover:text-accent-hover font-semibold disabled:opacity-40"
          >
            {status === 'saving' ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    )
  }

  if (value) {
    return (
      <button
        onClick={() => setEditing(true)}
        className="w-full text-left bg-surface border border-line rounded-2xl p-4 hover:border-accent/40 transition-colors"
      >
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm font-semibold text-fg">My notes</p>
          <span className="text-sm text-accent">Edit</span>
        </div>
        <p className="text-fg text-sm leading-snug whitespace-pre-wrap">{value}</p>
      </button>
    )
  }

  return (
    <button
      onClick={() => setEditing(true)}
      className="w-full min-h-12 text-left border border-dashed border-line-strong rounded-2xl px-4 py-3 text-sm text-muted hover:text-fg hover:border-accent/40 transition-colors"
    >
      + Add a note
    </button>
  )
}
