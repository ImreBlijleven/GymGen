'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Route, Mountain, CircleDashed, Gauge } from 'lucide-react'
import BackButton from '@/components/BackButton'
import { StepBar, QuestionBlock, OptionButton, OptionRow } from '@/components/Wizard'
import { Button, ErrorNote, GeneratingScreen } from '@/components/ui'
import { generateAndStore, errorMessage, withViewTransition } from '@/lib/client'
import type { RunInput, RunType, RunTerrain } from '@/lib/types'

const DURATIONS: RunInput['duration'][] = [20, 30, 45, 60, 90]

const RUN_TYPES: { value: RunType; label: string; desc: string }[] = [
  { value: 'easy', label: 'Easy run', desc: 'Comfortable pace, conversational effort' },
  { value: 'tempo', label: 'Tempo run', desc: 'Comfortably hard, sustained effort' },
  { value: 'interval', label: 'Intervals', desc: 'Alternating fast bursts with recovery' },
  { value: 'long run', label: 'Long run', desc: 'Slow and steady, build endurance' },
]

const TERRAINS: { value: RunTerrain; label: string; icon: React.ReactNode }[] = [
  { value: 'road', label: 'Road', icon: <Route size={18} aria-hidden /> },
  { value: 'trail', label: 'Trail', icon: <Mountain size={18} aria-hidden /> },
  { value: 'track', label: 'Track', icon: <CircleDashed size={18} aria-hidden /> },
  { value: 'treadmill', label: 'Treadmill', icon: <Gauge size={18} aria-hidden /> },
]

export default function RunPage() {
  const router = useRouter()
  const [step, setStep] = useState(0)
  const [input, setInput] = useState<Partial<RunInput>>({})
  const [sessionContext, setSessionContext] = useState('')
  const [lastContext, setLastContext] = useState<string | undefined>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(context?: string) {
    setLoading(true)
    setError(null)
    setLastContext(context)
    try {
      // The database only knows chat/choices/saved as sources; cardio wizards count as "choices"
      const id = await generateAndStore({ mode: 'run', run: input, session_context: context || undefined }, 'choices')
      router.push(`/workout/${id}/overview`)
    } catch (e) {
      setError(errorMessage(e))
      setLoading(false)
    }
  }

  function choose(patch: Partial<RunInput>) {
    setInput(i => ({ ...i, ...patch }))
    withViewTransition(() => setStep(s => s + 1))
  }

  if (loading) return <GeneratingScreen title="Planning your run" />

  return (
    <main className="flex-1 flex flex-col max-w-lg mx-auto w-full px-4 pt-4 pb-safe">
      <BackButton onClick={step > 0 ? () => withViewTransition(() => { setError(null); setStep(step - 1) }) : undefined} href="/" />
      <StepBar step={step} total={4} />

      {error && <ErrorNote message={error} onRetry={() => submit(lastContext)} />}

      {step === 0 && (
        <QuestionBlock title="How long is your run?">
          <div className="grid grid-cols-3 gap-3">
            {DURATIONS.map(d => (
              <OptionButton key={d} label={`${d} min`} selected={input.duration === d} onClick={() => choose({ duration: d })} />
            ))}
          </div>
        </QuestionBlock>
      )}

      {step === 1 && (
        <QuestionBlock title="What kind of run?">
          <div className="flex flex-col gap-3">
            {RUN_TYPES.map(t => (
              <OptionRow key={t.value} label={t.label} desc={t.desc} selected={input.run_type === t.value} onClick={() => choose({ run_type: t.value })} />
            ))}
          </div>
        </QuestionBlock>
      )}

      {step === 2 && (
        <QuestionBlock title="Where are you running?">
          <div className="grid grid-cols-2 gap-3">
            {TERRAINS.map(t => (
              <OptionButton key={t.value} label={t.label} icon={t.icon} selected={input.terrain === t.value} onClick={() => choose({ terrain: t.value })} />
            ))}
          </div>
        </QuestionBlock>
      )}

      {step === 3 && (
        <QuestionBlock title="Anything to add?">
          <label htmlFor="run-context" className="block text-sm text-muted mb-2">Optional: goals, injuries, how you feel today</label>
          <textarea
            id="run-context"
            value={sessionContext}
            onChange={e => setSessionContext(e.target.value)}
            placeholder="e.g. training for a 10K next month, I tend to get shin splints…"
            rows={4}
            className="w-full bg-surface border border-line-strong rounded-xl px-4 py-3 text-fg placeholder:text-muted focus:border-accent resize-none transition-colors mb-4"
          />
          <Button className="w-full mb-2" onClick={() => submit(sessionContext)}>Generate Run</Button>
          <Button variant="ghost" className="w-full" onClick={() => submit()}>Skip</Button>
        </QuestionBlock>
      )}
    </main>
  )
}
