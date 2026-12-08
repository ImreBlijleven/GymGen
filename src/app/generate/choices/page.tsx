'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Dumbbell, House, Hotel, Trees, ChevronRight } from 'lucide-react'
import BackButton from '@/components/BackButton'
import { StepBar, QuestionBlock, OptionButton, OptionRow } from '@/components/Wizard'
import { Button, ErrorNote, GeneratingScreen } from '@/components/ui'
import { generateAndStore, errorMessage, withViewTransition } from '@/lib/client'
import type { ChoicesInput, MuscleGroup, Location, Intensity } from '@/lib/types'

const MUSCLE_GROUPS: MuscleGroup[] = ['chest', 'back', 'legs', 'shoulders', 'arms', 'core', 'full body', 'cardio']
const DURATIONS = [15, 30, 45, 60, 90] as const
const LOCATIONS: { value: Location; label: string; icon: React.ReactNode }[] = [
  { value: 'gym', label: 'Gym', icon: <Dumbbell size={18} aria-hidden /> },
  { value: 'home', label: 'Home', icon: <House size={18} aria-hidden /> },
  { value: 'hotel', label: 'Hotel', icon: <Hotel size={18} aria-hidden /> },
  { value: 'outdoors', label: 'Outdoors', icon: <Trees size={18} aria-hidden /> },
]
const INTENSITIES: { value: Intensity; label: string; desc: string }[] = [
  { value: 'light', label: 'Light', desc: 'Easy, recovery pace' },
  { value: 'moderate', label: 'Moderate', desc: 'Challenging but sustainable' },
  { value: 'hard', label: 'Hard', desc: 'Push your limits' },
]

export default function ChoicesPage() {
  const router = useRouter()
  const [step, setStep] = useState(0)
  const [choices, setChoices] = useState<Partial<ChoicesInput>>({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(final: ChoicesInput) {
    setLoading(true)
    setError(null)
    try {
      const id = await generateAndStore({ mode: 'choices', choices: final }, 'choices')
      router.push(`/workout/${id}/overview`)
    } catch (e) {
      setError(errorMessage(e))
      setLoading(false)
    }
  }

  function pick<K extends keyof ChoicesInput>(key: K, value: ChoicesInput[K]) {
    const next = { ...choices, [key]: value }
    setChoices(next)
    if (step === 3) submit(next as ChoicesInput)
    else withViewTransition(() => setStep(step + 1))
  }

  function toggleMuscle(m: MuscleGroup) {
    const current = choices.muscle_groups ?? []
    const next = current.includes(m) ? current.filter(x => x !== m) : [...current, m]
    setChoices(c => ({ ...c, muscle_groups: next }))
  }

  if (loading) return <GeneratingScreen title="Building your workout" />

  const muscles = choices.muscle_groups ?? []

  return (
    <main className="flex-1 flex flex-col max-w-lg mx-auto w-full px-4 pt-4 pb-safe">
      <BackButton onClick={step > 0 ? () => withViewTransition(() => { setError(null); setStep(step - 1) }) : undefined} href="/" />
      <StepBar step={step} total={4} />

      {error && <ErrorNote message={error} onRetry={() => submit(choices as ChoicesInput)} />}

      {step === 0 && (
        <QuestionBlock title="How long do you have?">
          <div className="grid grid-cols-3 gap-3">
            {DURATIONS.map(d => (
              <OptionButton key={d} label={`${d} min`} selected={choices.duration === d} onClick={() => pick('duration', d)} />
            ))}
          </div>
        </QuestionBlock>
      )}

      {step === 1 && (
        <QuestionBlock title="Where are you?">
          <div className="grid grid-cols-2 gap-3">
            {LOCATIONS.map(l => (
              <OptionButton key={l.value} label={l.label} icon={l.icon} selected={choices.location === l.value} onClick={() => pick('location', l.value)} />
            ))}
          </div>
        </QuestionBlock>
      )}

      {step === 2 && (
        <QuestionBlock title="What do you want to work on?">
          <p id="muscle-hint" className="text-muted text-sm -mt-4 mb-4">Pick one or more.</p>
          <div className="grid grid-cols-2 gap-3" role="group" aria-describedby="muscle-hint">
            {MUSCLE_GROUPS.map(m => (
              <button
                key={m}
                type="button"
                onClick={() => toggleMuscle(m)}
                aria-pressed={muscles.includes(m)}
                className={`min-h-12 py-3 px-4 rounded-xl border text-sm font-medium capitalize transition-colors ${
                  muscles.includes(m) ? 'bg-accent/15 border-accent text-accent' : 'bg-surface border-line text-fg'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <Button className="w-full mt-4" onClick={() => withViewTransition(() => setStep(3))} disabled={muscles.length === 0}>
            {muscles.length === 0 ? 'Pick at least one' : `Next · ${muscles.length} selected`}
            {muscles.length > 0 && <ChevronRight size={18} aria-hidden />}
          </Button>
        </QuestionBlock>
      )}

      {step === 3 && (
        <QuestionBlock title="Intensity today?">
          <div className="flex flex-col gap-3">
            {INTENSITIES.map(i => (
              <OptionRow key={i.value} label={i.label} desc={i.desc} selected={choices.intensity === i.value} onClick={() => pick('intensity', i.value)} />
            ))}
          </div>
        </QuestionBlock>
      )}
    </main>
  )
}
