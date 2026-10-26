'use client'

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
      <div className="bg-[var(--surface)] border border-amber-500/40 rounded-2xl p-4">
        <p className="text-xs text-[var(--muted)] uppercase tracking-wide font-medium mb-2">My notes</p>
        <textarea
          ref={textareaRef}
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save()
            if (e.key === 'Escape') { setDraft(value ?? ''); close() }
          }}
          maxLength={2000}
          rows={3}
          placeholder="e.g. seat height 4, use 20 kg next time, keep elbows tucked…"
          className="w-full bg-transparent text-white text-sm leading-snug placeholder:text-[var(--muted)] focus:outline-none resize-none"
        />
        <div className="flex items-center justify-end gap-3 mt-2">
          {status === 'error' && <span className="text-xs text-red-400 mr-auto">Couldn&apos;t save, try again</span>}
          <button
            onClick={() => { setDraft(value ?? ''); setStatus('idle'); close() }}
            disabled={status === 'saving'}
            className="text-xs text-[var(--muted)] hover:text-white disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            onClick={save}
            disabled={status === 'saving'}
            className="text-xs text-amber-400 hover:text-amber-300 font-medium disabled:opacity-40"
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
        className="w-full text-left bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-4 hover:border-amber-500/40 transition-colors"
      >
        <div className="flex items-center justify-between mb-2">
          <p className="text-xs text-[var(--muted)] uppercase tracking-wide font-medium">My notes</p>
          <span className="text-xs text-[var(--muted)]">Edit</span>
        </div>
        <p className="text-white text-sm leading-snug whitespace-pre-wrap">{value}</p>
      </button>
    )
  }

  return (
    <button
      onClick={() => setEditing(true)}
      className="w-full text-left border border-dashed border-[var(--border)] rounded-2xl px-4 py-3 text-sm text-[var(--muted)] hover:text-white hover:border-amber-500/40 transition-colors"
    >
      + Add a note
    </button>
  )
}
