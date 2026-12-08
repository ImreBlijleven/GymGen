'use client'

import { useEffect, useId, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Check, LogOut } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import BackButton from '@/components/BackButton'
import { Button, PageSpinner, ErrorNote } from '@/components/ui'
import { useToast } from '@/components/Toaster'
import type { Profile, FitnessLevel, Gender } from '@/lib/types'
import { EQUIPMENT_GROUPS } from '@/lib/exerciseDB'
import { clearCache } from '@/lib/useCached'

const INPUT = 'w-full bg-surface border border-line-strong rounded-xl px-4 py-3 text-fg placeholder:text-muted focus:border-accent transition-colors'

export default function ProfilePage() {
  const router = useRouter()
  const toast = useToast()
  const [profile, setProfile] = useState<Partial<Profile>>({})
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) { router.push('/'); return }
      const { data: p, error } = await supabase.from('profiles').select('*').eq('id', data.user.id).maybeSingle()
      if (error) setLoadError(true)
      if (p) setProfile(p)
      setLoading(false)
    })
  }, [router])

  function edit(patch: Partial<Profile>) {
    setProfile(p => ({ ...p, ...patch }))
    setDirty(true)
  }

  async function save() {
    const supabase = createClient()
    setSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { router.push('/'); return }
    const { error } = await supabase.from('profiles').upsert({ ...profile, id: user.id })
    setSaving(false)
    if (error) {
      toast.show('Profile not saved. Try again.', { tone: 'error' })
    } else {
      setDirty(false)
      toast.show('Profile saved')
    }
  }

  async function signOut() {
    await createClient().auth.signOut()
    clearCache()
    router.push('/')
  }

  function toggleEquipment(item: string) {
    const current = profile.default_equipment ?? []
    edit({ default_equipment: current.includes(item) ? current.filter(e => e !== item) : [...current, item] })
  }

  if (loading) return <PageSpinner />

  return (
    <main className="flex-1 flex flex-col max-w-lg mx-auto w-full">
      <div className="flex-1 px-4 pt-4 pb-6">
        <BackButton href="/" label="Home" />
        <h1 className="font-display text-4xl font-extrabold uppercase leading-none tracking-wide text-fg mb-6">Profile</h1>

        {loadError && <ErrorNote message="Couldn’t load your profile. Changes you save will still be stored." onRetry={() => location.reload()} />}

        <div className="flex flex-col gap-6">
          <TextField label="Name">
            {id => (
              <input id={id} type="text" autoComplete="given-name" value={profile.name ?? ''} onChange={e => edit({ name: e.target.value })} placeholder="Your name" className={INPUT} />
            )}
          </TextField>

          <TextField label="Age">
            {id => (
              <input
                id={id}
                type="number"
                inputMode="numeric"
                min={10}
                max={100}
                value={profile.age ?? ''}
                onChange={e => edit({ age: parseInt(e.target.value) || null })}
                placeholder="e.g. 28"
                className={`${INPUT} tabular`}
              />
            )}
          </TextField>

          <ChoiceGroup label="Fitness level">
            {(['beginner', 'intermediate', 'advanced'] as FitnessLevel[]).map(level => (
              <Chip key={level} selected={profile.fitness_level === level} onClick={() => edit({ fitness_level: level })} className="flex-1">
                {level}
              </Chip>
            ))}
          </ChoiceGroup>

          <ChoiceGroup label="Gender">
            {([
              { value: 'male', label: 'Male' },
              { value: 'female', label: 'Female' },
              { value: 'other', label: 'Other' },
              { value: 'prefer_not_to_say', label: 'Prefer not to say' },
            ] as { value: Gender; label: string }[]).map(opt => (
              <Chip key={opt.value} selected={profile.gender === opt.value} onClick={() => edit({ gender: opt.value })}>
                {opt.label}
              </Chip>
            ))}
          </ChoiceGroup>

          <TextField label="Gym preferences">
            {id => (
              <textarea id={id} value={profile.preferences ?? ''} onChange={e => edit({ preferences: e.target.value || null })} placeholder="e.g. bad knee, prefer low-impact cardio, no overhead pressing…" rows={3} className={`${INPUT} resize-none`} />
            )}
          </TextField>

          <TextField label="Running preferences">
            {id => (
              <textarea id={id} value={profile.run_preferences ?? ''} onChange={e => edit({ run_preferences: e.target.value || null })} placeholder="e.g. training for a 10K, comfortable at 5:30/km, tend to get shin splints…" rows={3} className={`${INPUT} resize-none`} />
            )}
          </TextField>

          <TextField label="Swimming preferences">
            {id => (
              <textarea id={id} value={profile.swim_preferences ?? ''} onChange={e => edit({ swim_preferences: e.target.value || null })} placeholder="e.g. intermediate level, only freestyle and backstroke, 25m pool…" rows={3} className={`${INPUT} resize-none`} />
            )}
          </TextField>

          <section aria-labelledby="equipment-title">
            <h2 id="equipment-title" className="text-sm font-semibold text-fg">Available equipment</h2>
            <p className="text-sm text-muted mb-3">
              {(profile.default_equipment ?? []).length} selected · used when you don’t say otherwise
            </p>
            <div className="flex flex-col gap-4">
              {EQUIPMENT_GROUPS.map(group => (
                <ChoiceGroup key={group.label} label={group.label} small grid>
                  {group.items.map(item => (
                    <Chip key={item} selected={(profile.default_equipment ?? []).includes(item)} onClick={() => toggleEquipment(item)} className="justify-start text-left">
                      {item}
                    </Chip>
                  ))}
                </ChoiceGroup>
              ))}
            </div>
          </section>

          <Button variant="ghost" onClick={signOut} className="self-center">
            <LogOut size={16} aria-hidden />Sign out
          </Button>
        </div>
      </div>

      {/* Save stays in reach on a long form */}
      <div className="sticky bottom-0 px-4 pt-3 pb-safe border-t border-line bg-canvas/95 backdrop-blur-sm">
        <Button className="w-full" onClick={save} disabled={saving || !dirty}>
          {saving ? 'Saving…' : dirty ? 'Save profile' : <><Check size={18} aria-hidden />All changes saved</>}
        </Button>
      </div>
    </main>
  )
}

function TextField({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-fg mb-2">{label}</label>
      {children(id)}
    </div>
  )
}

function ChoiceGroup({ label, children, small, grid }: { label: string; children: ReactNode; small?: boolean; grid?: boolean }) {
  const id = useId()
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className={small ? 'text-sm text-muted mb-2' : 'text-sm font-semibold text-fg mb-2'}>{label}</p>
      <div className={grid ? 'grid grid-cols-2 gap-2' : 'flex flex-wrap gap-2'}>{children}</div>
    </div>
  )
}

function Chip({ selected, onClick, children, className = '' }: { selected: boolean; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`min-h-12 px-4 rounded-xl border text-sm font-medium capitalize transition-colors inline-flex items-center justify-center gap-2 ${
        selected ? 'bg-accent/15 border-accent text-accent' : 'bg-surface border-line text-fg hover:border-accent/40'
      } ${className}`}
    >
      {selected && <Check size={16} className="shrink-0" aria-hidden />}
      {children}
    </button>
  )
}
