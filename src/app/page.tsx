'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { MessageSquareText, Zap, Footprints, Waves, Bookmark, UserRound, ChevronRight, Play, RotateCcw } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { User } from '@supabase/supabase-js'
import type { Workout } from '@/lib/types'
import AuthForm from '@/components/AuthForm'
import { DumbbellLogo } from '@/components/DumbbellLogo'
import { PageSpinner } from '@/components/ui'
import { api, latestProgress, type WorkoutProgress } from '@/lib/client'

export default function Home() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user)
      setLoading(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => {
      setUser(session?.user ?? null)
    })
    return () => subscription.unsubscribe()
  }, [])

  if (loading) return <PageSpinner />
  if (!user) return <AuthForm />

  return (
    <main className="flex-1 flex flex-col max-w-lg mx-auto w-full px-4 pt-6 pb-safe">
      <header className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-3">
          <DumbbellLogo size={26} />
          <h1 className="font-display text-4xl font-extrabold uppercase tracking-wide text-fg leading-none">GymGen</h1>
        </div>
        <Link
          href="/profile"
          aria-label="Profile"
          title="Profile"
          className="w-12 h-12 sm:w-11 sm:h-11 -mr-2 inline-flex items-center justify-center rounded-xl text-muted hover:text-fg hover:bg-surface"
        >
          <UserRound size={22} aria-hidden />
        </Link>
      </header>

      <ContinueCard />

      <div className="flex flex-col gap-8">
        <Section title="Gym">
          <ModeRow href="/generate/chat" icon={<MessageSquareText size={20} />} title="Chat" description="Describe your workout in plain language" />
          <ModeRow href="/generate/choices" icon={<Zap size={20} />} title="Quick Build" description="Answer a few questions, get a plan instantly" />
        </Section>

        <Section title="Cardio">
          <ModeRow href="/generate/run" icon={<Footprints size={20} />} title="Running" description="Plan a run — easy, tempo, intervals, or long" />
          <ModeRow href="/generate/swim" icon={<Waves size={20} />} title="Swimming" description="Build a swim session for any goal" />
        </Section>

        <Section title="Library">
          <ModeRow href="/generate/saved" icon={<Bookmark size={20} />} title="Saved Workouts" description="Resume a plan or request a variation" />
        </Section>
      </div>
    </main>
  )
}

/** Primary entry point: resume the session in progress, otherwise repeat the most recent workout. */
function ContinueCard() {
  const [state, setState] = useState<{ workout: Workout; progress: WorkoutProgress | null } | null>(null)

  useEffect(() => {
    const inProgress = latestProgress()
    const request = inProgress
      ? api<{ workout: Workout }>(`/api/workouts/${inProgress.id}`).then(d => ({ workout: d.workout, progress: inProgress.progress }))
      : api<{ workouts: Workout[] }>('/api/workouts').then(d => (d.workouts[0] ? { workout: d.workouts[0], progress: null } : null))
    request.then(setState).catch(() => setState(null))
  }, [])

  if (!state) return null
  const { workout, progress } = state
  const total = workout.plan.exercises.length
  const href = progress ? `/workout/${workout.id}` : `/workout/${workout.id}/overview`

  return (
    <Link
      href={href}
      className="group mb-8 flex items-center gap-4 rounded-2xl bg-accent p-5 text-on-accent transition-transform active:scale-[0.98]"
    >
      <span className="w-12 h-12 shrink-0 rounded-full bg-on-accent/10 inline-flex items-center justify-center">
        {progress ? <Play size={22} fill="currentColor" aria-hidden /> : <RotateCcw size={22} aria-hidden />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold opacity-75">
          {progress ? `Continue · exercise ${Math.min(progress.index + 1, total)} of ${total}` : 'Repeat your last workout'}
        </span>
        <span className="block font-display text-2xl font-extrabold uppercase leading-tight line-clamp-2">{workout.title}</span>
      </span>
      <ChevronRight size={22} className="shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="font-display text-xl font-bold uppercase tracking-wider text-muted mb-2">{title}</h2>
      <div className="rounded-2xl border border-line bg-surface divide-y divide-line overflow-hidden">{children}</div>
    </section>
  )
}

function ModeRow({ href, icon, title, description }: { href: string; icon: ReactNode; title: string; description: string }) {
  return (
    <Link href={href} className="flex items-center gap-4 px-4 py-4 hover:bg-surface-2 transition-colors">
      <span className="w-10 h-10 shrink-0 rounded-xl bg-accent/12 text-accent inline-flex items-center justify-center" aria-hidden>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-fg">{title}</span>
        <span className="block text-muted text-sm mt-0.5">{description}</span>
      </span>
      <ChevronRight size={18} className="text-muted shrink-0" aria-hidden />
    </Link>
  )
}
