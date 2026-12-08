'use client'

import { useEffect, useState, useCallback, useRef, use } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { X, Bookmark, BookmarkCheck, ListOrdered, ChevronLeft, ChevronDown, Check, Lightbulb, Dumbbell, Plus } from 'lucide-react'
import type { Workout, Exercise } from '@/lib/types'
import { findGif } from '@/lib/exerciseGifs'
import ExerciseNotes from '@/components/ExerciseNotes'
import { Button, IconButton, PageSpinner, ConfirmSheet, ErrorNote, useDialogFocus } from '@/components/ui'
import { useToast } from '@/components/Toaster'
import { api, getWorkout, errorMessage, formatSeconds, loadProgress, saveProgress, clearProgress, withViewTransition, type WorkoutProgress } from '@/lib/client'

interface ExerciseEnriched {
  gifUrl: string | null
  gifLoading: boolean
}

interface Rest {
  endsAt: number
  total: number
  upNext: string
}

const DEMO_PREF = 'gymgen:showDemo'

/** Sets in an exercise; a timed exercise without sets counts as one round. */
const setCount = (e: Exercise) => Math.max(1, e.sets ?? 1)

export default function WorkoutPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const searchParams = useSearchParams()
  const toast = useToast()

  const [workout, setWorkout] = useState<Workout | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [progress, setProgress] = useState<WorkoutProgress | null>(null)
  const [exerciseData, setExerciseData] = useState<Record<string, ExerciseEnriched>>({})
  const [rest, setRest] = useState<Rest | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [showDemo, setShowDemo] = useState(false)
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [confirmEnd, setConfirmEnd] = useState(false)
  const [finished, setFinished] = useState<{ seconds: number; sets: number; exercises: number } | null>(null)
  const [wakeLockSupported, setWakeLockSupported] = useState(true)
  const [announce, setAnnounce] = useState('')
  const headingRef = useRef<HTMLHeadingElement>(null)

  const load = useCallback(() => {
    getWorkout(id)
      .then(w => {
        setWakeLockSupported('wakeLock' in navigator)
        setShowDemo(localStorage.getItem(DEMO_PREF) === '1')
        setWorkout(w)
        const stored = loadProgress(id)
        const startParam = searchParams.get('start')
        const max = Math.max(0, w.plan.exercises.length - 1)
        const base: WorkoutProgress = stored ?? { index: 0, setsDone: {}, startedAt: Date.now(), updatedAt: Date.now() }
        const index = startParam !== null ? parseInt(startParam) || 0 : base.index
        setProgress({ ...base, index: Math.min(Math.max(index, 0), max) })
      })
      .catch(e => setLoadError(errorMessage(e)))
  }, [id, searchParams])

  useEffect(() => { load() }, [load])

  // Keep progress on the device so a refresh or app switch resumes here
  useEffect(() => {
    if (progress && !finished) saveProgress(id, progress)
  }, [id, progress, finished])

  // Wake Lock
  useEffect(() => {
    if (!workout || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    ;(navigator.wakeLock as WakeLock).request('screen').then(l => { lock = l }).catch(() => {})
    return () => { lock?.release() }
  }, [workout])

  const index = progress?.index ?? 0
  const currentName = workout?.plan.exercises[index]?.name
  const haveDemo = !!currentName && currentName in exerciseData
  useEffect(() => {
    if (!currentName || !showDemo || haveDemo) return
    findGif(currentName)
      .catch(() => null)
      .then(gifUrl => setExerciseData(prev => ({ ...prev, [currentName]: { gifUrl, gifLoading: false } })))
  }, [currentName, showDemo, haveDemo])

  // Rest timer runs on wall-clock time, so it stays right when the phone sleeps or the tab is backgrounded
  const restLeft = rest ? Math.max(0, Math.ceil((rest.endsAt - now) / 1000)) : 0
  useEffect(() => {
    if (!rest) return
    const t = setInterval(() => {
      const t2 = Date.now()
      setNow(t2)
      if (t2 >= rest.endsAt) {
        setRest(null)
        setAnnounce(`Rest over. ${rest.upNext}`)
        navigator.vibrate?.([200, 100, 200])
      }
    }, 250)
    return () => clearInterval(t)
  }, [rest])

  async function saveWorkout() {
    if (!workout || saveStatus === 'saving') return
    if (saveStatus === 'saved') {
      toast.show('Already in your library')
      return
    }
    setSaveStatus('saving')
    try {
      await api(`/api/workouts/${id}/save`, { method: 'POST', json: { name: workout.title, pinned: false } })
      setSaveStatus('saved')
      toast.show('Saved to your library')
    } catch (e) {
      setSaveStatus('idle')
      toast.show(errorMessage(e), { tone: 'error' })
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

  if (!workout || !progress) return <PageSpinner />

  const exercises = workout.plan.exercises
  if (exercises.length === 0) {
    return (
      <main className="flex-1 flex flex-col justify-center max-w-lg mx-auto w-full px-4 gap-4">
        <h1 className="font-display text-4xl font-extrabold uppercase text-fg">No exercises yet</h1>
        <p className="text-muted">This workout is empty. Add exercises in the overview first.</p>
        <Link href={`/workout/${id}/overview`}><Button className="w-full">Open overview</Button></Link>
      </main>
    )
  }

  const exercise = exercises[index]
  const total = setCount(exercise)
  const done = Math.min(progress.setsDone[index] ?? 0, total)
  const isLast = index === exercises.length - 1
  const enriched = exerciseData[exercise.name]
  const timed = !exercise.sets && !!exercise.duration_seconds

  function update(patch: Partial<WorkoutProgress>) {
    setProgress(p => (p ? { ...p, ...patch, updatedAt: Date.now() } : p))
  }

  /** Moves to exercise i; `restAfter` starts the rest that belongs to the move, in the same update. */
  function goTo(i: number, restAfter?: Rest) {
    withViewTransition(() => {
      setRest(restAfter ?? null)
      update({ index: i })
    })
    window.scrollTo({ top: 0 })
    requestAnimationFrame(() => headingRef.current?.focus({ preventScroll: true }))
  }

  function setDone(count: number) {
    update({ setsDone: { ...progress!.setsDone, [index]: count } })
  }

  function makeRest(seconds: number, upNext: string): Rest | undefined {
    if (seconds <= 0) return undefined
    setNow(Date.now())
    return { endsAt: Date.now() + seconds * 1000, total: seconds, upNext }
  }

  function completeSet() {
    const next = done + 1
    setDone(next)
    if (next < total) {
      setRest(makeRest(exercise.rest_seconds, `Next: set ${next + 1} of ${total}`) ?? null)
      setAnnounce(`Set ${next} done. Rest ${formatSeconds(exercise.rest_seconds)}.`)
    } else if (!isLast) {
      const nextName = exercises[index + 1].name
      goTo(index + 1, makeRest(exercise.rest_seconds, `Up next: ${nextName}`))
      setAnnounce(`${exercise.name} done. Rest, then ${nextName}.`)
    } else {
      finish({ ...progress!.setsDone, [index]: next })
    }
  }

  function finish(setsDone: Record<number, number>) {
    setRest(null)
    const sets = Object.values(setsDone).reduce((a, b) => a + b, 0)
    const completedExercises = exercises.filter((e, i) => (setsDone[i] ?? 0) >= setCount(e)).length
    setFinished({ seconds: Math.round((Date.now() - progress!.startedAt) / 1000), sets, exercises: completedExercises })
    clearProgress(id)
  }

  function endWorkout() {
    clearProgress(id)
    router.push('/')
  }

  function toggleDemo() {
    setShowDemo(s => {
      localStorage.setItem(DEMO_PREF, s ? '0' : '1')
      return !s
    })
  }

  const primaryLabel = timed
    ? (isLast ? 'Done · finish workout' : 'Done')
    : done >= total
      ? (isLast ? 'Finish workout' : 'Next exercise')
      : `Complete set ${done + 1} of ${total}`

  return (
    <main className="flex-1 flex flex-col max-w-lg mx-auto w-full workout-active">
      <p className="sr-only" aria-live="assertive">{announce}</p>

      {/* Header */}
      {/* Sticky, and kept clear of the iOS status-bar edge zone (which swallows taps near the top) */}
      <header
        className="sticky top-0 z-20 px-2 pb-3 border-b border-line bg-canvas/95 backdrop-blur-sm"
        style={{ marginTop: 'calc(-1 * var(--safe-top))', paddingTop: 'calc(var(--safe-top) + 1.25rem)' }}
      >
        <div className="flex items-center gap-1">
          <IconButton label="End workout" onClick={() => setConfirmEnd(true)}><X size={22} aria-hidden /></IconButton>
          <div className="flex-1 min-w-0 text-center">
            <p className="text-xs text-muted truncate">{workout.title}</p>
            <p className="font-display text-lg font-bold uppercase tracking-wider text-fg tabular">
              Exercise {index + 1} / {exercises.length}
            </p>
          </div>
          <IconButton
            label={saveStatus === 'saved' ? 'Saved to library' : 'Save to library'}
            aria-pressed={saveStatus === 'saved'}
            onClick={saveWorkout}
            aria-busy={saveStatus === 'saving'}
            className={saveStatus === 'saved' ? '!text-accent' : ''}
          >
            {saveStatus === 'saved' ? <BookmarkCheck size={22} aria-hidden /> : <Bookmark size={22} aria-hidden />}
          </IconButton>
          <IconButton label="Workout overview" onClick={() => router.push(`/workout/${id}/overview?resume=${index}`)}>
            <ListOrdered size={22} aria-hidden />
          </IconButton>
        </div>
        {/* One plate per exercise, filled by completed sets */}
        <div className="flex gap-1 px-2 mt-2" aria-hidden>
          {exercises.map((e, i) => {
            const fill = i < index ? 1 : Math.min((progress.setsDone[i] ?? 0) / setCount(e), 1)
            return (
              <div key={i} className={`flex-1 h-1.5 rounded-full overflow-hidden ${i === index ? 'bg-accent/25' : 'bg-line'}`}>
                <div className="h-full bg-accent origin-left transition-transform duration-300" style={{ transform: `scaleX(${fill})` }} />
              </div>
            )
          })}
        </div>
      </header>

      {/* Exercise */}
      <div className="flex-1 flex flex-col px-4 pt-5 pb-6">
        <h1 ref={headingRef} tabIndex={-1} className="font-display text-5xl font-extrabold uppercase leading-[0.95] tracking-wide text-fg mb-4 outline-none">
          {exercise.name}
        </h1>

        <dl className="grid grid-cols-3 gap-2 mb-5">
          {exercise.sets && exercise.reps ? <Stat label="Sets × reps" value={`${exercise.sets} × ${exercise.reps}`} /> : null}
          {exercise.duration_seconds ? <Stat label="Duration" value={formatSeconds(exercise.duration_seconds)} /> : null}
          <Stat label="Rest" value={formatSeconds(exercise.rest_seconds)} />
          {exercise.equipment && exercise.equipment.toLowerCase() !== 'bodyweight' && (
            <Stat label="Equipment" value={exercise.equipment} small />
          )}
        </dl>

        {/* Set tracker: tap a plate to correct the count */}
        {!timed && (
          <div className="mb-5">
            <p id="sets-label" className="text-sm text-muted mb-2">
              {done >= total ? 'All sets done' : `${done} of ${total} sets done`}
            </p>
            <div className="flex gap-2" role="group" aria-labelledby="sets-label">
              {Array.from({ length: total }, (_, s) => {
                const isDone = s < done
                return (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={isDone}
                    aria-label={`Set ${s + 1}`}
                    onClick={() => setDone(isDone && s === done - 1 ? s : s + 1)}
                    className={`flex-1 min-h-12 rounded-xl border-2 font-display text-xl font-bold tabular inline-flex items-center justify-center transition-colors ${
                      isDone ? 'bg-accent border-accent text-on-accent' : s === done ? 'border-accent/60 text-fg' : 'border-line text-muted'
                    }`}
                  >
                    {isDone ? <Check size={20} strokeWidth={3} aria-hidden /> : s + 1}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {exercise.tips && (
          <div className="flex gap-3 bg-accent/10 border border-accent/25 rounded-xl p-3 mb-3">
            <Lightbulb size={18} className="text-accent shrink-0 mt-0.5" aria-hidden />
            <p className="text-accent-soft text-sm">{exercise.tips}</p>
          </div>
        )}

        <ExerciseNotes
          key={index}
          workoutId={id}
          exerciseIndex={index}
          value={exercise.user_notes}
          onSaved={notes => setWorkout(w => {
            if (!w) return w
            const updated = [...w.plan.exercises]
            updated[index] = { ...updated[index], user_notes: notes }
            return { ...w, plan: { ...w.plan, exercises: updated } }
          })}
        />

        {/* Demo and how-to, folded away so the set button stays in reach */}
        <button
          type="button"
          onClick={toggleDemo}
          aria-expanded={showDemo}
          aria-controls="demo"
          className="mt-3 min-h-12 w-full flex items-center justify-between rounded-xl px-4 text-sm font-medium text-muted hover:text-fg bg-surface border border-line"
        >
          {showDemo ? 'Hide demo & how-to' : 'Show demo & how-to'}
          <ChevronDown size={18} className={`transition-transform ${showDemo ? 'rotate-180' : ''}`} aria-hidden />
        </button>
        {showDemo && (
          <div id="demo" className="mt-3 flex flex-col gap-3">
            {!enriched || enriched.gifLoading ? (
              <div className="rounded-2xl bg-surface aspect-video animate-pulse motion-reduce:animate-none" aria-label="Loading demo" />
            ) : enriched.gifUrl ? (
              <div className="rounded-2xl overflow-hidden bg-surface aspect-video flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element -- animated GIF from an external host */}
                <img src={enriched.gifUrl} alt={`Demonstration of ${exercise.name}`} className="w-full h-full object-contain" loading="lazy" />
              </div>
            ) : (
              <div className="rounded-2xl bg-surface aspect-video flex flex-col items-center justify-center gap-2 text-muted">
                <Dumbbell size={32} aria-hidden />
                <span className="text-sm">No demo available</span>
              </div>
            )}
            {(exercise.instructions ?? []).length > 0 && (
              <div className="bg-surface border border-line rounded-2xl p-4">
                <h2 className="text-sm font-semibold text-fg mb-2">How to</h2>
                <ol className="flex flex-col gap-2">
                  {exercise.instructions!.map((step, i) => (
                    <li key={i} className="flex gap-3 text-sm text-fg">
                      <span className="shrink-0 w-5 h-5 rounded-full bg-accent/20 text-accent text-xs flex items-center justify-center font-bold">{i + 1}</span>
                      <span className="leading-snug">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        )}

        {!wakeLockSupported && (
          <p className="text-center text-xs text-muted mt-4">This browser can’t keep the screen on. Turn off auto-lock to avoid interruptions.</p>
        )}
      </div>

      {/* Sticky action bar, in thumb reach */}
      <div className="sticky bottom-0 px-4 pt-3 pb-safe border-t border-line bg-canvas/95 backdrop-blur-sm">
        {rest ? (
          <div className="rest-pop" key={rest.endsAt}>
            <div className="flex items-end justify-between mb-2">
              <div>
                <p className="text-sm text-muted">Rest</p>
                <p className="text-sm text-fg font-medium">{rest.upNext}</p>
              </div>
              <p className="font-display text-6xl font-extrabold leading-none text-accent tabular" aria-label={`${restLeft} seconds of rest left`}>
                {Math.floor(restLeft / 60)}:{String(restLeft % 60).padStart(2, '0')}
              </p>
            </div>
            <div className="h-1.5 rounded-full bg-line overflow-hidden mb-3" aria-hidden>
              <div className="h-full bg-accent origin-left transition-transform duration-300 ease-linear" style={{ transform: `scaleX(${restLeft / rest.total})` }} />
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" className="flex-1" onClick={() => setRest(r => (r ? { ...r, endsAt: r.endsAt + 15_000, total: r.total + 15 } : r))}>
                <Plus size={16} aria-hidden />15s
              </Button>
              <Button className="flex-[2]" onClick={() => setRest(null)}>Skip rest</Button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2">
            {index > 0 && (
              <Button variant="secondary" size="lg" className="w-14 px-0" aria-label="Previous exercise" title="Previous exercise" onClick={() => goTo(index - 1)}>
                <ChevronLeft size={24} aria-hidden />
              </Button>
            )}
            <Button
              size="lg"
              className="flex-1 font-display uppercase tracking-wider text-xl font-extrabold"
              onClick={() => {
                if (timed || done < total) completeSet()
                else if (isLast) finish(progress.setsDone)
                else goTo(index + 1)
              }}
            >
              {primaryLabel}
            </Button>
          </div>
        )}
      </div>

      {confirmEnd && (
        <ConfirmSheet
          title="End workout?"
          body="Your progress on this workout will be cleared."
          confirmLabel="End workout"
          cancelLabel="Keep going"
          destructive
          onConfirm={endWorkout}
          onCancel={() => setConfirmEnd(false)}
        />
      )}

      {finished && (
        <FinishDialog>
            <div>
              <p className="text-accent text-sm font-semibold">{workout.title}</p>
              <h2 id="done-title" className="font-display text-5xl font-extrabold uppercase leading-none text-fg mt-1">Workout done</h2>
            </div>
            <dl className="grid grid-cols-3 gap-2">
              <Stat label="Time" value={`${Math.floor(finished.seconds / 60)}:${String(finished.seconds % 60).padStart(2, '0')}`} />
              <Stat label="Sets" value={String(finished.sets)} />
              <Stat label="Exercises" value={`${finished.exercises}/${exercises.length}`} />
            </dl>
            {saveStatus === 'saved' ? (
              <p className="flex items-center justify-center gap-2 min-h-12 text-accent font-medium"><BookmarkCheck size={18} aria-hidden />In your library</p>
            ) : (
              <Button onClick={saveWorkout} disabled={saveStatus === 'saving'} autoFocus>
                <Bookmark size={18} aria-hidden />
                {saveStatus === 'saving' ? 'Saving…' : 'Save to library'}
              </Button>
            )}
            <Button variant="secondary" onClick={() => router.push('/')}>Back to home</Button>
        </FinishDialog>
      )}
    </main>
  )
}

/** End-of-workout summary: modal, so focus stays inside until the user picks where to go. */
function FinishDialog({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useDialogFocus(ref)
  return (
    <div className="fixed inset-0 bg-black/75 flex items-end justify-center z-50 px-4 pb-safe">
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="done-title" className="rest-pop bg-surface border border-line rounded-3xl w-full max-w-lg p-6 flex flex-col gap-5">
        {children}
      </div>
    </div>
  )
}

function Stat({ label, value, small }: { label: string; value: string; small?: boolean }) {
  return (
    <div className="bg-surface rounded-xl px-3 py-2.5 text-center flex flex-col-reverse justify-center">
      <dt className="text-xs text-muted mt-0.5">{label}</dt>
      <dd className={`font-display font-bold text-fg tabular leading-tight ${small ? 'text-lg capitalize' : 'text-2xl'}`}>{value}</dd>
    </div>
  )
}
