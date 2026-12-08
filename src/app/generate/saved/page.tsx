'use client'

import { useCallback, useEffect, useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Bookmark, Pencil, Trash2, Play, Shuffle } from 'lucide-react'
import BackButton from '@/components/BackButton'
import { Button, IconButton, PageSpinner, Spinner, ErrorNote } from '@/components/ui'
import { useToast } from '@/components/Toaster'
import { api, errorMessage, formatDate, generateAndStore } from '@/lib/client'
import type { Workout } from '@/lib/types'

interface SavedEntry {
  id: string
  name: string
  pinned: boolean
  created_at: string
  workout: Workout | null
}

export default function SavedPage() {
  const router = useRouter()
  const toast = useToast()
  const [saved, setSaved] = useState<SavedEntry[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [generating, setGenerating] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const editRef = useRef<HTMLInputElement>(null)

  const load = useCallback(() => {
    api<{ saved: SavedEntry[] }>('/api/saved')
      .then(d => setSaved(d.saved ?? []))
      .catch(e => setLoadError(errorMessage(e)))
  }, [])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    if (editingId) editRef.current?.select()
  }, [editingId])

  async function confirmRename(entry: SavedEntry) {
    const name = editName.trim()
    setEditingId(null)
    if (!name || name === entry.name) return
    setSaved(prev => prev!.map(s => (s.id === entry.id ? { ...s, name } : s)))
    try {
      await api(`/api/saved/${entry.id}`, { method: 'PATCH', json: { name } })
    } catch (e) {
      setSaved(prev => prev!.map(s => (s.id === entry.id ? { ...s, name: entry.name } : s)))
      toast.show(`Name not saved. ${errorMessage(e)}`, { tone: 'error' })
    }
  }

  async function deleteSaved(id: string) {
    try {
      await api(`/api/saved/${id}`, { method: 'DELETE' })
      setSaved(prev => prev!.filter(s => s.id !== id))
      toast.show('Removed from your library')
    } catch (e) {
      toast.show(`Couldn’t remove it. ${errorMessage(e)}`, { tone: 'error' })
    } finally {
      setConfirmDelete(null)
    }
  }

  async function requestVariation(workoutId: string, savedId: string) {
    setGenerating(savedId)
    try {
      const id = await generateAndStore({ mode: 'saved', workout_id: workoutId, variation: true }, 'saved')
      router.push(`/workout/${id}/overview`)
    } catch (e) {
      setGenerating(null)
      toast.show(`Couldn’t make a variation. ${errorMessage(e)}`, { tone: 'error' })
    }
  }

  if (loadError) {
    return (
      <main className="flex-1 flex flex-col max-w-lg mx-auto w-full px-4 pt-4">
        <BackButton href="/" label="Home" />
        <h1 className="font-display text-4xl font-extrabold uppercase text-fg mb-4">Saved workouts</h1>
        <ErrorNote message={loadError} onRetry={() => { setLoadError(null); load() }} />
      </main>
    )
  }

  if (!saved) return <PageSpinner />

  return (
    <main className="flex-1 flex flex-col max-w-lg mx-auto w-full px-4 pt-4 pb-safe">
      <BackButton href="/" label="Home" />
      <h1 className="font-display text-4xl font-extrabold uppercase leading-none tracking-wide text-fg mb-6">Saved workouts</h1>

      {saved.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center pb-16">
          <span className="w-14 h-14 rounded-2xl bg-accent/12 text-accent inline-flex items-center justify-center">
            <Bookmark size={26} aria-hidden />
          </span>
          <p className="text-fg font-medium">No saved workouts yet</p>
          <p className="text-muted text-sm max-w-xs">
            During a workout, tap the bookmark at the top to keep it here.
          </p>
          <Link href="/" className="mt-2"><Button variant="secondary">Generate a workout</Button></Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {saved.map(entry => {
            const w = entry.workout
            const titleId = `saved-${entry.id}`
            return (
              <li key={entry.id} aria-labelledby={titleId} className="bg-surface border border-line rounded-2xl p-4">
                <div className="flex items-start gap-1 -mr-2 -mt-1">
                  {editingId === entry.id ? (
                    <form className="flex-1 min-w-0 py-1" onSubmit={e => { e.preventDefault(); confirmRename(entry) }}>
                      <label htmlFor={`rename-${entry.id}`} className="sr-only">Workout name</label>
                      <input
                        id={`rename-${entry.id}`}
                        ref={editRef}
                        value={editName}
                        onChange={e => setEditName(e.target.value)}
                        onBlur={() => confirmRename(entry)}
                        onKeyDown={e => { if (e.key === 'Escape') setEditingId(null) }}
                        className="w-full bg-surface-2 border border-accent rounded-lg px-3 py-2 text-fg"
                      />
                    </form>
                  ) : (
                    <h2 id={titleId} className="flex-1 min-w-0 pt-2.5 font-semibold text-fg leading-snug">{entry.name}</h2>
                  )}
                  {editingId !== entry.id && confirmDelete !== entry.id && (
                    <>
                      <IconButton label={`Rename ${entry.name}`} onClick={() => { setEditingId(entry.id); setEditName(entry.name) }}>
                        <Pencil size={18} aria-hidden />
                      </IconButton>
                      <IconButton label={`Remove ${entry.name}`} onClick={() => setConfirmDelete(entry.id)} className="hover:text-danger">
                        <Trash2 size={18} aria-hidden />
                      </IconButton>
                    </>
                  )}
                </div>

                {confirmDelete === entry.id ? (
                  <div role="group" aria-label={`Remove ${entry.name}?`} className="mt-3 flex items-center gap-2">
                    <p className="flex-1 text-sm text-fg">Remove from your library?</p>
                    <Button variant="secondary" onClick={() => setConfirmDelete(null)} autoFocus>Cancel</Button>
                    <Button variant="danger" onClick={() => deleteSaved(entry.id)}>Remove</Button>
                  </div>
                ) : (
                  <>
                    <p className="text-muted text-sm mb-3">
                      {w && <>{w.duration_minutes} min · <span className="capitalize">{w.location}</span> · </>}{formatDate(entry.created_at)}
                    </p>

                    {w && (w.muscle_groups ?? []).length > 0 && (
                      <ul className="flex gap-1.5 flex-wrap mb-4" aria-label="Muscle groups">
                        {w.muscle_groups.map(m => (
                          <li key={m} className="text-xs px-2 py-1 rounded-lg bg-surface-2 text-fg/85 capitalize">{m}</li>
                        ))}
                      </ul>
                    )}

                    {w ? (
                      <div className="flex gap-2">
                        <Button className="flex-1" onClick={() => router.push(`/workout/${w.id}`)}>
                          <Play size={16} fill="currentColor" aria-hidden />Start
                        </Button>
                        <Button variant="secondary" className="flex-1" onClick={() => requestVariation(w.id, entry.id)} disabled={generating !== null}>
                          {generating === entry.id ? <><Spinner size={16} label="Generating variation" />Generating…</> : <><Shuffle size={16} aria-hidden />Variation</>}
                        </Button>
                      </div>
                    ) : (
                      <p className="text-sm text-muted">The original workout was deleted.</p>
                    )}
                  </>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </main>
  )
}
