'use client'

import { useEffect, useState, use, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { ArrowUp, ArrowDown, GripVertical, NotebookPen, Shuffle, Trash2, Plus, Pencil, Check, StickyNote, Play } from 'lucide-react'
import type { Workout, Exercise } from '@/lib/types'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  verticalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  arrayMove,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import ExerciseNotes from '@/components/ExerciseNotes'
import BackButton from '@/components/BackButton'
import { Button, IconButton, Spinner, ErrorNote, Skel, useDelayed } from '@/components/ui'
import { useToast } from '@/components/Toaster'
import { api, getWorkout, errorMessage, formatSeconds } from '@/lib/client'

// Stable per-row identity that survives reordering (name + index went stale after a move)
let keySeq = 0
const newKey = () => `ex-${++keySeq}`

interface SortableExerciseProps {
  id: string
  index: number
  exercise: Exercise
  editing: boolean
  swapping: boolean
  anyBusy: boolean
  isCurrent?: boolean
  notesOpen: boolean
  moveOpen: boolean
  onToggleMove: () => void
  onSwap: () => void
  onRemove: () => void
  onToggleNotes: () => void
}

function exerciseSummary(e: Exercise) {
  if (e.sets && e.reps) return `${e.sets} × ${e.reps} reps`
  if (e.duration_seconds) return formatSeconds(e.duration_seconds)
  return null
}

function SortableExercise({ id, index, exercise, editing, swapping, anyBusy, isCurrent, notesOpen, moveOpen, onToggleMove, onSwap, onRemove, onToggleNotes }: SortableExerciseProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: !editing })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
    zIndex: isDragging ? 10 : undefined,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`rounded-2xl pl-2 pr-1 py-2 flex items-center gap-1 border ${isDragging ? 'shadow-[0_8px_24px_rgba(0,0,0,0.5)]' : ''} ${
        isCurrent ? 'bg-accent/10 border-accent/40' : 'bg-surface border-line'
      }`}
    >
      {editing ? (
        <button
          type="button"
          {...attributes}
          {...listeners}
          onClick={onToggleMove}
          aria-expanded={moveOpen}
          className={`shrink-0 w-12 h-12 sm:w-11 sm:h-11 inline-flex items-center justify-center rounded-xl hover:text-fg cursor-grab active:cursor-grabbing touch-none ${moveOpen ? 'text-accent bg-surface-2' : 'text-muted'}`}
          aria-label={`Move ${exercise.name}. Drag, tap for up and down buttons, or press space and then arrow keys.`}
        >
          <GripVertical size={18} aria-hidden />
        </button>
      ) : (
        <span className="shrink-0 w-11 text-center font-display text-xl font-bold text-muted tabular" aria-hidden>{index + 1}</span>
      )}

      <div className="flex-1 min-w-0 py-1">
        <p className="text-fg font-medium leading-snug">{exercise.name}</p>
        <p className="text-muted text-sm mt-0.5">
          {exerciseSummary(exercise)}
          {exercise.equipment && exercise.equipment.toLowerCase() !== 'bodyweight' && (
            <span className="capitalize"> · {exercise.equipment}</span>
          )}
        </p>
        {exercise.user_notes && !notesOpen && (
          <p className="flex items-center gap-1.5 text-accent-soft text-sm mt-1 min-w-0">
            <StickyNote size={14} className="shrink-0" aria-hidden />
            <span className="truncate">{exercise.user_notes}</span>
          </p>
        )}
      </div>

      {editing && (
        <>
          <IconButton
            label={exercise.user_notes ? `Edit note for ${exercise.name}` : `Add note to ${exercise.name}`}
            aria-expanded={notesOpen}
            onClick={onToggleNotes}
            className={notesOpen || exercise.user_notes ? 'text-accent' : ''}
          >
            <NotebookPen size={18} aria-hidden />
          </IconButton>
          <IconButton label={`Swap ${exercise.name} for a similar exercise`} onClick={onSwap} disabled={anyBusy}>
            {swapping ? <Spinner size={16} label="Swapping" /> : <Shuffle size={18} aria-hidden />}
          </IconButton>
          <IconButton label={`Remove ${exercise.name}`} onClick={onRemove} disabled={anyBusy} className="hover:text-danger">
            <Trash2 size={18} aria-hidden />
          </IconButton>
        </>
      )}
    </div>
  )
}

interface AddRowProps {
  insertIndex: number
  isOpen: boolean
  isLoading: boolean
  disabled: boolean
  onOpen: () => void
  onCancel: () => void
  onSubmit: (desc: string) => void
}

function AddRow({ insertIndex, isOpen, isLoading, disabled, onOpen, onCancel, onSubmit }: AddRowProps) {
  const [desc, setDesc] = useState('')

  if (isOpen) {
    return (
      <form
        onSubmit={e => { e.preventDefault(); if (desc.trim()) onSubmit(desc.trim()) }}
        className="my-2 bg-surface border border-accent/40 rounded-2xl pl-4 pr-1 py-1 flex gap-1 items-center"
      >
        <label htmlFor={`add-${insertIndex}`} className="sr-only">Exercise to add at position {insertIndex + 1}</label>
        <input
          id={`add-${insertIndex}`}
          autoFocus
          value={desc}
          onChange={e => setDesc(e.target.value)}
          onKeyDown={e => { if (e.key === 'Escape') onCancel() }}
          placeholder="e.g. a core exercise, bicep curl…"
          className="flex-1 min-w-0 bg-transparent text-fg text-sm placeholder:text-muted py-2"
        />
        {isLoading ? (
          <span className="w-12 h-12 sm:w-11 sm:h-11 inline-flex items-center justify-center"><Spinner size={18} label="Adding exercise" /></span>
        ) : (
          <>
            <button type="submit" disabled={!desc.trim()} className="min-h-12 sm:min-h-11 px-3 text-sm text-accent hover:text-accent-hover font-semibold disabled:opacity-40">Add</button>
            <button type="button" onClick={onCancel} className="min-h-12 sm:min-h-11 px-3 text-sm text-muted hover:text-fg">Cancel</button>
          </>
        )}
      </form>
    )
  }

  return (
    <button
      type="button"
      onClick={() => { setDesc(''); onOpen() }}
      disabled={disabled}
      className="w-full min-h-12 sm:min-h-11 flex items-center justify-center gap-2 text-muted hover:text-accent transition-colors group disabled:opacity-40"
      aria-label={`Add exercise at position ${insertIndex + 1}`}
    >
      <span className="h-px bg-line group-hover:bg-accent/40 transition-colors flex-1" />
      <Plus size={16} aria-hidden />
      <span className="h-px bg-line group-hover:bg-accent/40 transition-colors flex-1" />
    </button>
  )
}

/** Same frame and row heights as the loaded overview; appears only if loading takes over 300ms. */
function OverviewSkeleton() {
  const show = useDelayed(true)
  if (!show) return <main className="flex-1" aria-busy="true" />
  return (
    <main className="flex-1 flex flex-col max-w-lg mx-auto w-full px-4 pt-4" aria-busy="true" aria-label="Loading workout">
      <Skel className="h-11 w-20 mb-2" />
      <Skel className="h-9 w-64 mb-2" />
      <Skel className="h-5 w-48 mb-5" />
      <Skel className="h-5 w-28 mb-2" />
      <div className="flex flex-col gap-2">
        {[0, 1, 2, 3, 4].map(i => (
          <div key={i} className="rounded-2xl pl-2 pr-1 py-2 flex items-center gap-1 border bg-surface border-line">
            <span className="w-12 h-12 sm:w-11 sm:h-11 shrink-0" />
            <div className="flex-1 py-1">
              <Skel className="h-5 w-44" />
              <Skel className="h-4 w-28 mt-1.5" />
            </div>
          </div>
        ))}
      </div>
    </main>
  )
}

export default function WorkoutOverviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const searchParams = useSearchParams()
  const toast = useToast()
  const resumeParam = searchParams.get('resume')
  const resumeIndex = resumeParam !== null ? parseInt(resumeParam) || 0 : null

  const [workout, setWorkout] = useState<Workout | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [exercises, setExercises] = useState<Exercise[]>([])
  const [keys, setKeys] = useState<string[]>([])
  const [editing, setEditing] = useState(false)
  const [swapping, setSwapping] = useState<number | null>(null)
  const [adding, setAdding] = useState<number | null>(null) // index to insert before (exercises.length = append)
  const [addingLoading, setAddingLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [notesOpen, setNotesOpen] = useState<string | null>(null) // key of the exercise whose note editor is open
  const [moveOpen, setMoveOpen] = useState<string | null>(null) // key of the exercise showing Move up / Move down
  const [announcement, setAnnouncement] = useState('')

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const load = useCallback(() => {
    getWorkout(id)
      .then(w => {
        setWorkout(w)
        setExercises(w.plan.exercises)
        setKeys(w.plan.exercises.map(newKey))
      })
      .catch(e => setLoadError(errorMessage(e)))
  }, [id])

  useEffect(() => { load() }, [load])

  /** Saves the list; on failure puts the previous list back and says so. */
  const persist = useCallback(async (updated: Exercise[], previous: { exercises: Exercise[]; keys: string[] }) => {
    setSaving(true)
    try {
      await api(`/api/workouts/${id}/reorder`, { method: 'PATCH', json: { exercises: updated } })
    } catch (e) {
      setExercises(previous.exercises)
      setKeys(previous.keys)
      toast.show(`Change not saved. ${errorMessage(e)}`, { tone: 'error' })
    } finally {
      setSaving(false)
    }
  }, [id, toast])

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    moveExercise(keys.indexOf(active.id as string), keys.indexOf(over.id as string))
  }

  /** Reorder by drag or by the Move up / Move down buttons (the no-drag alternative). */
  function moveExercise(from: number, to: number) {
    if (to < 0 || to >= exercises.length || from === to) return
    const previous = { exercises, keys }
    const newExercises = arrayMove(exercises, from, to)
    setExercises(newExercises)
    setKeys(arrayMove(keys, from, to))
    setAnnouncement(`${exercises[from].name} moved to position ${to + 1} of ${exercises.length}`)
    persist(newExercises, previous)
  }

  async function swapExercise(index: number) {
    setSwapping(index)
    try {
      const { exercise } = await api<{ exercise: Exercise }>(`/api/workouts/${id}/swap`, { method: 'POST', json: { exercise_index: index } })
      setExercises(prev => { const u = [...prev]; u[index] = exercise; return u })
      toast.show(`Swapped in ${exercise.name}`)
    } catch (e) {
      toast.show(`Couldn’t swap. ${errorMessage(e)}`, { tone: 'error' })
    } finally {
      setSwapping(null)
    }
  }

  function removeExercise(index: number) {
    const previous = { exercises, keys }
    const removed = exercises[index]
    const updated = exercises.filter((_, i) => i !== index)
    setExercises(updated)
    setKeys(keys.filter((_, i) => i !== index))
    persist(updated, previous)
    toast.show(`Removed ${removed.name}`, {
      action: {
        label: 'Undo',
        onClick: () => {
          setExercises(previous.exercises)
          setKeys(previous.keys)
          persist(previous.exercises, { exercises: updated, keys: previous.keys.filter((_, i) => i !== index) })
        },
      },
    })
  }

  async function addExercise(insertIndex: number, description: string) {
    setAddingLoading(true)
    try {
      const { exercise } = await api<{ exercise: Exercise }>(`/api/workouts/${id}/add`, {
        method: 'POST',
        json: { description, insert_index: insertIndex },
      })
      setExercises(prev => { const u = [...prev]; u.splice(insertIndex, 0, exercise); return u })
      setKeys(prev => { const u = [...prev]; u.splice(insertIndex, 0, newKey()); return u })
      setAdding(null)
    } catch (e) {
      toast.show(`Couldn’t add that exercise. ${errorMessage(e)}`, { tone: 'error' })
    } finally {
      setAddingLoading(false)
    }
  }

  if (loadError) {
    return (
      <main className="flex-1 flex flex-col justify-center max-w-lg mx-auto w-full px-4 gap-4">
        <h1 className="font-display text-4xl font-extrabold uppercase text-fg">Can’t open this workout</h1>
        <ErrorNote message={loadError} onRetry={() => { setLoadError(null); load() }} />
        <div className="flex gap-2">
          <Link href="/generate/saved" className="flex-1"><Button variant="secondary" className="w-full">Saved workouts</Button></Link>
          <Link href="/" className="flex-1"><Button variant="secondary" className="w-full">Home</Button></Link>
        </div>
      </main>
    )
  }

  if (!workout) return <OverviewSkeleton />

  const equipmentNeeded = Array.from(
    new Set(exercises.map(e => e.equipment).filter((eq): eq is string => !!eq && eq.toLowerCase() !== 'bodyweight')),
  )
  const anyBusy = swapping !== null || addingLoading
  const resuming = resumeIndex !== null && resumeIndex < exercises.length
  const startHref = `/workout/${id}${resuming ? `?start=${resumeIndex}` : ''}`

  const addRow = (insertIndex: number) => (
    <AddRow
      insertIndex={insertIndex}
      isOpen={adding === insertIndex}
      isLoading={addingLoading && adding === insertIndex}
      disabled={anyBusy}
      onOpen={() => setAdding(insertIndex)}
      onCancel={() => setAdding(null)}
      onSubmit={desc => addExercise(insertIndex, desc)}
    />
  )

  return (
    <main className="flex-1 flex flex-col max-w-lg mx-auto w-full">
      <div className="flex-1 px-4 pt-4">
        <BackButton href={resuming ? startHref : '/'} label={resuming ? 'Back to workout' : 'Home'} />

        <header className="mb-5">
          <h1 className="font-display text-4xl font-extrabold uppercase leading-none tracking-wide text-fg">{workout.title}</h1>
          <p className="text-muted text-sm mt-2">
            {workout.duration_minutes} min · <span className="capitalize">{workout.plan.muscle_groups.join(', ')}</span>
          </p>
        </header>

        {equipmentNeeded.length > 0 && (
          <section aria-labelledby="equipment-title" className="mb-5">
            <h2 id="equipment-title" className="text-sm font-semibold text-fg mb-2">Equipment needed</h2>
            <ul className="flex flex-wrap gap-2">
              {equipmentNeeded.map(eq => (
                <li key={eq} className="text-sm px-3 py-1.5 rounded-xl bg-surface border border-line text-fg capitalize">{eq}</li>
              ))}
            </ul>
          </section>
        )}

        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-semibold text-fg">
            {exercises.length} exercises
            <span className="ml-2 font-normal text-muted" aria-live="polite">{saving ? 'Saving…' : ''}</span>
          </h2>
          <button
            type="button"
            onClick={() => { setEditing(e => !e); setAdding(null); setNotesOpen(null); setMoveOpen(null) }}
            aria-pressed={editing}
            className="-mr-2 min-h-12 sm:min-h-11 px-3 inline-flex items-center gap-1.5 rounded-xl text-sm font-semibold text-accent hover:text-accent-hover"
          >
            {editing ? <><Check size={16} aria-hidden />Done</> : <><Pencil size={16} aria-hidden />Edit plan</>}
          </button>
        </div>

        <p className="sr-only" role="status" aria-live="polite">{announcement}</p>

        {exercises.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line-strong p-6 text-center mb-6">
            <p className="text-fg font-medium">No exercises left</p>
            <p className="text-muted text-sm mt-1 mb-3">Add at least one to start this workout.</p>
            {addRow(0)}
          </div>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={keys} strategy={verticalListSortingStrategy}>
              <ol className={`flex flex-col mb-6 ${editing ? '' : 'gap-2'}`}>
                {editing && <li>{addRow(0)}</li>}
                {exercises.map((exercise, i) => (
                  <li key={keys[i]} className="flex flex-col">
                    <SortableExercise
                      id={keys[i]}
                      index={i}
                      exercise={exercise}
                      editing={editing}
                      swapping={swapping === i}
                      anyBusy={anyBusy}
                      isCurrent={resuming && i === resumeIndex}
                      notesOpen={notesOpen === keys[i]}
                      moveOpen={moveOpen === keys[i]}
                      onToggleMove={() => { setNotesOpen(null); setMoveOpen(open => (open === keys[i] ? null : keys[i])) }}
                      onSwap={() => swapExercise(i)}
                      onRemove={() => removeExercise(i)}
                      onToggleNotes={() => { setMoveOpen(null); setNotesOpen(open => (open === keys[i] ? null : keys[i])) }}
                    />
                    {editing && moveOpen === keys[i] && (
                      <div className="mt-2 flex gap-2" role="group" aria-label={`Move ${exercise.name}`}>
                        <Button variant="secondary" className="flex-1" onClick={() => moveExercise(i, i - 1)} disabled={i === 0 || saving}>
                          <ArrowUp size={16} aria-hidden />Move up
                        </Button>
                        <Button variant="secondary" className="flex-1" onClick={() => moveExercise(i, i + 1)} disabled={i === exercises.length - 1 || saving}>
                          <ArrowDown size={16} aria-hidden />Move down
                        </Button>
                      </div>
                    )}
                    {notesOpen === keys[i] && (
                      <div className="mt-2">
                        <ExerciseNotes
                          workoutId={id}
                          exerciseIndex={i}
                          value={exercise.user_notes}
                          startEditing
                          onClose={() => setNotesOpen(null)}
                          onSaved={notes => setExercises(prev => {
                            const u = [...prev]
                            u[i] = { ...u[i], user_notes: notes }
                            return u
                          })}
                        />
                      </div>
                    )}
                    {editing && addRow(i + 1)}
                  </li>
                ))}
              </ol>
            </SortableContext>
          </DndContext>
        )}
      </div>

      <div className="sticky bottom-0 px-4 pt-3 pb-safe border-t border-line bg-canvas/95 backdrop-blur-sm">
        <Button
          size="lg"
          className="w-full font-display uppercase tracking-wider text-xl font-extrabold"
          disabled={exercises.length === 0 || anyBusy}
          onClick={() => router.push(startHref)}
        >
          <Play size={20} fill="currentColor" aria-hidden />
          {resuming ? `Resume at exercise ${resumeIndex + 1}` : 'Begin workout'}
        </Button>
      </div>
    </main>
  )
}
