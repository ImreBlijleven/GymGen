// Client-side helpers: API calls with friendly errors, formatting, and workout progress.
import type { Workout, WorkoutPlan, GenerationMode } from '@/lib/types'
import { flushSync } from 'react-dom'

const STATUS_MESSAGES: Record<number, string> = {
  401: 'Your session has expired. Sign in again.',
  404: 'We couldn’t find that workout. It may have been deleted.',
  500: 'Something went wrong on our side. Try again.',
}

// Our own routes return user-facing text for these statuses (validation, rate limit, generation failure)
const TRUSTED_SERVER_MESSAGE = new Set([400, 429, 502])

/** fetch + JSON that throws an Error whose message is safe to show to the user. */
export async function api<T>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {}
  let res: Response
  try {
    res = await fetch(url, {
      ...rest,
      headers: json !== undefined ? { 'Content-Type': 'application/json', ...rest.headers } : rest.headers,
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    })
  } catch {
    throw new Error('No connection. Check your internet and try again.')
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: unknown } | null
    const serverText = TRUSTED_SERVER_MESSAGE.has(res.status) && typeof body?.error === 'string' ? body.error : null
    throw new Error(STATUS_MESSAGES[res.status] ?? serverText ?? 'Something went wrong on our side. Try again.')
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

export function errorMessage(e: unknown) {
  return e instanceof Error ? e.message : 'Something went wrong. Try again.'
}

export async function getWorkout(id: string) {
  const { workout } = await api<{ workout: Workout }>(`/api/workouts/${id}`)
  return workout
}

// One attempt per distinct request: a retry of the same request reuses the generated plan and
// the idempotency key, so a store that timed out after succeeding never creates a second workout.
const attempts = new Map<string, { key: string; plan?: WorkoutPlan }>()

/** Generate a plan and store it as a workout; returns the new workout id. */
export async function generateAndStore(body: Record<string, unknown>, source: GenerationMode) {
  const signature = JSON.stringify(body)
  let attempt = attempts.get(signature)
  if (!attempt) {
    attempt = { key: crypto.randomUUID() }
    attempts.set(signature, attempt)
  }
  if (!attempt.plan) {
    attempt.plan = (await api<{ plan: WorkoutPlan }>('/api/generate', { method: 'POST', json: body })).plan
  }
  const { workout } = await api<{ workout: Workout }>('/api/workouts', {
    method: 'POST',
    headers: { 'Idempotency-Key': attempt.key },
    json: { plan: attempt.plan, source },
  })
  attempts.delete(signature)
  return workout.id
}

/** 45 → "45s", 60 → "1 min", 90 → "1:30 min" — one notation everywhere. */
export function formatSeconds(s: number) {
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  const rest = s % 60
  return rest === 0 ? `${m} min` : `${m}:${String(rest).padStart(2, '0')} min`
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

// ---- Workout progress, kept on the device so a refresh or PWA reload resumes where you were

export interface WorkoutProgress {
  index: number
  setsDone: Record<number, number>
  startedAt: number
  updatedAt: number
  /** Running rest timer, as wall-clock times, so it survives an app switch or the page being reloaded. */
  rest?: { endsAt: number; total: number } | null
}

const key = (id: string) => `gymgen:progress:${id}`

export function loadProgress(id: string): WorkoutProgress | null {
  try {
    const raw = localStorage.getItem(key(id))
    return raw ? (JSON.parse(raw) as WorkoutProgress) : null
  } catch {
    return null
  }
}

export function saveProgress(id: string, p: WorkoutProgress) {
  try { localStorage.setItem(key(id), JSON.stringify(p)) } catch { /* storage full or blocked */ }
}

export function clearProgress(id: string) {
  try { localStorage.removeItem(key(id)) } catch { /* ignore */ }
}

/** Most recent in-progress workout on this device (for the home "continue" card). */
export function latestProgress(): { id: string; progress: WorkoutProgress } | null {
  try {
    let best: { id: string; progress: WorkoutProgress } | null = null
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (!k?.startsWith('gymgen:progress:')) continue
      const p = JSON.parse(localStorage.getItem(k) ?? 'null') as WorkoutProgress | null
      if (p && (!best || p.updatedAt > best.progress.updatedAt)) best = { id: k.slice('gymgen:progress:'.length), progress: p }
    }
    // Stale after 12 hours: nobody resumes yesterday's session mid-set
    return best && Date.now() - best.progress.updatedAt < 12 * 3600_000 ? best : null
  } catch {
    return null
  }
}

/** "⌘" on Apple devices, "Ctrl" elsewhere, for shortcut hints. */
export function modKeyLabel() {
  if (typeof navigator === 'undefined') return 'Ctrl'
  return /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘' : 'Ctrl'
}

/**
 * Runs a state change inside a view transition (a short cross-fade, see globals.css) where the
 * browser supports it and the user hasn't asked for reduced motion; otherwise just runs it.
 */
export function withViewTransition(update: () => void) {
  const doc = typeof document !== 'undefined' ? (document as Document & { startViewTransition?: (cb: () => void) => unknown }) : null
  if (!doc?.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    update()
    return
  }
  doc.startViewTransition(() => flushSync(update))
}
