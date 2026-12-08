'use client'

import { useEffect, useState, useRef, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Bookmark, Pencil, Trash2, Play, Shuffle } from 'lucide-react'
import BackButton from '@/components/BackButton'
import { Button, IconButton, Spinner, ErrorNote, Skel, useDelayed } from '@/components/ui'
import { useToast } from '@/components/Toaster'
import { api, errorMessage, formatDate, generateAndStore } from '@/lib/client'
import { useCached } from '@/lib/useCached'
import type { Workout } from '@/lib/types'

interface SavedEntry {
  id: string
  name: string
  pinned: boolean
  created_at: string
  workout: Workout | null
}

const UNDO_MS = 8000

export default function SavedPage() {
  const router = useRouter()
  const toast = useToast()
  const { data, error, loading, mutate, retry } = useCached<{ saved: SavedEntry[] }>('/api/saved')
  const [generating, setGenerating] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [pendingDelete, setPendingDelete] = useState<string[]>([])
  const pendingTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const editRef = useRef<HTMLInputElement>(null)
  const showSkeleton = useDelayed(loading && !data)

  useEffect(() => {
    if (editingId) editRef.current?.select()
  }, [editingId])

  // A delete still waiting for its Undo window is sent right away when the user leaves the page
  useEffect(() => {
    const timers = pendingTimers.current
    const flush = () => {
      timers.forEach((t, id) => {
        clearTimeout(t)
        fetch(`/api/saved/${id}`, { method: 'DELETE', keepalive: true })
      })
      timers.clear()
    }
    window.addEventListener('pagehide', flush)
    return () => { window.removeEventListener('pagehide', flush); flush() }
  }, [])

  function setEntries(update: (list: SavedEntry[]) => SavedEntry[]) {
    mutate(prev => (prev ? { saved: update(prev.saved) } : prev))
  }

  async function confirmRename(entry: SavedEntry) {
    const name = editName.trim()
    setEditingId(null)
    if (!name || name === entry.name) return
    setEntries(list => list.map(s => (s.id === entry.id ? { ...s, name } : s)))
    try {
      await api(`/api/saved/${entry.id}`, { method: 'PATCH', json: { name } })
    } catch (e) {
      setEntries(list => list.map(s => (s.id === entry.id ? { ...s, name: entry.name } : s)))
      toast.show(`Name not saved. ${errorMessage(e)}`, { tone: 'error' })
    }
  }

  /** Hides the entry now; the request goes out when the Undo window closes. */
  function removeEntry(entry: SavedEntry) {
    setPendingDelete(p => [...p, entry.id])
    const timer = setTimeout(async () => {
      pendingTimers.current.delete(entry.id)
      try {
        await api(`/api/saved/${entry.id}`, { method: 'DELETE' })
        setEntries(list => list.filter(s => s.id !== entry.id))
      } catch (e) {
        toast.show(`Couldn’t remove “${entry.name}”. ${errorMessage(e)}`, { tone: 'error' })
      } finally {
        setPendingDelete(p => p.filter(id => id !== entry.id))
      }
    }, UNDO_MS)
    pendingTimers.current.set(entry.id, timer)
    toast.show(`Removed “${entry.name}”`, {
      durationMs: UNDO_MS,
      action: {
        label: 'Undo',
        onClick: () => {
          clearTimeout(pendingTimers.current.get(entry.id))
          pendingTimers.current.delete(entry.id)
          setPendingDelete(p => p.filter(id => id !== entry.id))
        },
      },
    })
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

  const saved = data?.saved.filter(s => !pendingDelete.includes(s.id))

  return (
    <main className="flex-1 flex flex-col max-w-lg mx-auto w-full px-4 pt-4 pb-safe">
      <BackButton href="/" label="Home" />
      <h1 className="font-display text-4xl font-extrabold uppercase leading-none tracking-wide text-fg mb-6">Saved workouts</h1>

      {error && <ErrorNote message={error} onRetry={retry} />}

      {!saved ? (
        showSkeleton && (
          <ul className="flex flex-col gap-3" aria-busy="true" aria-label="Loading saved workouts">
            {[0, 1, 2].map(i => (
              <SavedCardFrame
                key={i}
                title={<Skel className="h-5 w-48 mt-3" />}
                tools={<><Skel className="w-12 h-12 sm:w-11 sm:h-11 rounded-xl" /><Skel className="w-12 h-12 sm:w-11 sm:h-11 rounded-xl" /></>}
                meta={<Skel className="h-4 w-40" />}
                tags={<><li><Skel className="h-6 w-14 rounded-lg" /></li><li><Skel className="h-6 w-20 rounded-lg" /></li></>}
                actions={<><Skel className="flex-1 h-12 rounded-xl" /><Skel className="flex-1 h-12 rounded-xl" /></>}
              />
            ))}
          </ul>
        )
      ) : saved.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center pb-16">
          <span className="w-14 h-14 rounded-2xl bg-accent/12 text-accent inline-flex items-center justify-center">
            <Bookmark size={26} aria-hidden />
          </span>
          <p className="text-fg font-medium">No saved workouts yet</p>
          <p className="text-muted text-sm max-w-xs">During a workout, tap the bookmark at the top to keep it here.</p>
          <Link href="/" className="mt-2"><Button variant="secondary">Generate a workout</Button></Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {saved.map(entry => {
            const w = entry.workout
            return (
              <SavedCardFrame
                key={entry.id}
                labelledBy={`saved-${entry.id}`}
                title={editingId === entry.id ? (
                  <form className="py-1" onSubmit={e => { e.preventDefault(); confirmRename(entry) }}>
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
                  <h2 id={`saved-${entry.id}`} className="pt-2.5 font-semibold text-fg leading-snug">{entry.name}</h2>
                )}
                tools={editingId !== entry.id && (
                  <>
                    <IconButton label={`Rename ${entry.name}`} onClick={() => { setEditingId(entry.id); setEditName(entry.name) }}>
                      <Pencil size={18} aria-hidden />
                    </IconButton>
                    <IconButton label={`Remove ${entry.name}`} onClick={() => removeEntry(entry)} className="hover:text-danger">
                      <Trash2 size={18} aria-hidden />
                    </IconButton>
                  </>
                )}
                meta={<>{w && <>{w.duration_minutes} min · <span className="capitalize">{w.location}</span> · </>}{formatDate(entry.created_at)}</>}
                tags={w && (w.muscle_groups ?? []).length > 0 && w.muscle_groups.map(m => (
                  <li key={m} className="text-xs px-2 py-1 rounded-lg bg-surface-2 text-fg/85 capitalize">{m}</li>
                ))}
                actions={w ? (
                  <>
                    <Button className="flex-1" onClick={() => router.push(`/workout/${w.id}`)}>
                      <Play size={16} fill="currentColor" aria-hidden />Start
                    </Button>
                    <Button variant="secondary" className="flex-1" onClick={() => requestVariation(w.id, entry.id)} disabled={generating !== null}>
                      {generating === entry.id ? <><Spinner size={16} label="Generating variation" />Generating…</> : <><Shuffle size={16} aria-hidden />Variation</>}
                    </Button>
                  </>
                ) : (
                  <p className="text-sm text-muted">The original workout was deleted.</p>
                )}
              />
            )
          })}
        </ul>
      )}
    </main>
  )
}

/** One layout for both the loaded card and its skeleton, so nothing shifts when data arrives. */
function SavedCardFrame({ labelledBy, title, tools, meta, tags, actions }: {
  labelledBy?: string
  title: ReactNode
  tools: ReactNode
  meta: ReactNode
  tags: ReactNode
  actions: ReactNode
}) {
  return (
    <li aria-labelledby={labelledBy} className="bg-surface border border-line rounded-2xl p-4">
      <div className="flex items-start gap-1 -mr-2 -mt-1">
        <div className="flex-1 min-w-0">{title}</div>
        {tools}
      </div>
      <div className="text-muted text-sm mb-3 min-h-5">{meta}</div>
      {tags && <ul className="flex gap-1.5 flex-wrap mb-4" aria-label="Muscle groups">{tags}</ul>}
      <div className="flex gap-2">{actions}</div>
    </li>
  )
}
