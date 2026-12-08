'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Building2, Sun, Waves } from 'lucide-react'
import BackButton from '@/components/BackButton'
import { StepBar, QuestionBlock, OptionButton, OptionRow } from '@/components/Wizard'
import { Button, ErrorNote, GeneratingScreen } from '@/components/ui'
import { generateAndStore, errorMessage, withViewTransition } from '@/lib/client'
import type { SwimInput, SwimFocus, SwimVenue } from '@/lib/types'

const DURATIONS: SwimInput['duration'][] = [20, 30, 45, 60]

const FOCUSES: { value: SwimFocus; label: string; desc: string }[] = [
  { value: 'fitness', label: 'Fitness', desc: 'Mix of cardio and strength in the water' },
  { value: 'technique', label: 'Technique', desc: 'Drills to sharpen form and efficiency' },
  { value: 'endurance', label: 'Endurance', desc: 'Longer sets at a steady pace' },
  { value: 'speed', label: 'Speed', desc: 'Short sprints and high-intensity intervals' },
]

const VENUES: { value: SwimVenue; label: string; icon: React.ReactNode }[] = [
  { value: 'indoor pool', label: 'Indoor pool', icon: <Building2 size={18} aria-hidden /> },
  { value: 'outdoor pool', label: 'Outdoor pool', icon: <Sun size={18} aria-hidden /> },
  { value: 'open water', label: 'Open water', icon: <Waves size={18} aria-hidden /> },
]

export default function SwimPage() {
  const router = useRouter()
  const [step, setStep] = useState(0)
  const [input, setInput] = useState<Partial<SwimInput>>({})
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
      const id = await generateAndStore({ mode: 'swim', swim: input, session_context: context || undefined }, 'choices')
      router.push(`/workout/${id}/overview`)
    } catch (e) {
      setError(errorMessage(e))
      setLoading(false)
    }
  }

  function choose(patch: Partial<SwimInput>) {
    setInput(i => ({ ...i, ...patch }))
    withViewTransition(() => setStep(s => s + 1))
  }

  if (loading) return <GeneratingScreen title="Planning your swim" />

  return (
    <main className="flex-1 flex flex-col max-w-lg mx-auto w-full px-4 pt-4 pb-safe">
      <BackButton onClick={step > 0 ? () => withViewTransition(() => { setError(null); setStep(step - 1) }) : undefined} href="/" />
      <StepBar step={step} total={4} />

      {error && <ErrorNote message={error} onRetry={() => submit(lastContext)} />}

      {step === 0 && (
        <QuestionBlock title="How long is your session?">
          <div className="grid grid-cols-2 gap-3">
            {DURATIONS.map(d => (
              <OptionButton key={d} label={`${d} min`} selected={input.duration === d} onClick={() => choose({ duration: d })} />
            ))}
          </div>
        </QuestionBlock>
      )}

      {step === 1 && (
        <QuestionBlock title="What's your focus?">
          <div className="flex flex-col gap-3">
            {FOCUSES.map(f => (
              <OptionRow key={f.value} label={f.label} desc={f.desc} selected={input.focus === f.value} onClick={() => choose({ focus: f.value })} />
            ))}
          </div>
        </QuestionBlock>
      )}

      {step === 2 && (
        <QuestionBlock title="Where are you swimming?">
          <div className="flex flex-col gap-3">
            {VENUES.map(v => (
              <OptionButton key={v.value} label={v.label} icon={v.icon} selected={input.venue === v.value} onClick={() => choose({ venue: v.value })} />
            ))}
          </div>
        </QuestionBlock>
      )}

      {step === 3 && (
        <QuestionBlock title="Anything to add?">
          <label htmlFor="swim-context" className="block text-sm text-muted mb-2">Optional: goals, strokes, how you feel today</label>
          <textarea
            id="swim-context"
            value={sessionContext}
            onChange={e => setSessionContext(e.target.value)}
            placeholder="e.g. I can only swim freestyle, 25m pool, training for an open water event…"
            rows={4}
            className="w-full bg-surface border border-line-strong rounded-xl px-4 py-3 text-fg placeholder:text-muted focus:border-accent resize-none transition-colors mb-4"
          />
          <Button className="w-full mb-2" onClick={() => submit(sessionContext)}>Generate Session</Button>
          <Button variant="ghost" className="w-full" onClick={() => submit()}>Skip</Button>
        </QuestionBlock>
      )}
    </main>
  )
}
