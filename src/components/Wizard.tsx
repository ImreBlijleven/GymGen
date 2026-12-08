'use client'

import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'

/** Step indicator: done steps solid, the current one half-lit, upcoming ones dim. */
export function StepBar({ step, total }: { step: number; total: number }) {
  return (
    <div className="flex gap-1 mb-8" role="img" aria-label={`Step ${step + 1} of ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <div
          key={i}
          className={`flex-1 h-1.5 rounded-full transition-colors ${i < step ? 'bg-accent' : i === step ? 'bg-accent/45' : 'bg-line'}`}
        />
      ))}
    </div>
  )
}

export function QuestionBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-labelledby="question-title">
      <h1 id="question-title" className="font-display text-4xl font-extrabold uppercase leading-none tracking-wide text-fg mb-6">
        {title}
      </h1>
      {children}
    </section>
  )
}

/** Single-choice answer that advances the wizard. `selected` marks the answer given earlier when stepping back. */
export function OptionButton({ label, icon, selected, onClick }: { label: string; icon?: ReactNode; selected?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`min-h-14 py-3 px-4 rounded-xl border font-medium transition-colors active:scale-95 flex items-center justify-center gap-2 ${
        selected ? 'bg-accent/15 border-accent text-accent' : 'bg-surface border-line hover:border-accent/50 text-fg'
      }`}
    >
      {icon}
      {label}
    </button>
  )
}

/** Single-choice answer with a description line. */
export function OptionRow({ label, desc, selected, onClick }: { label: string; desc: string; selected?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`flex items-center justify-between gap-3 p-4 rounded-xl border text-left transition-colors ${
        selected ? 'bg-accent/15 border-accent' : 'bg-surface border-line hover:border-accent/50'
      }`}
    >
      <span>
        <span className={`block font-medium ${selected ? 'text-accent' : 'text-fg'}`}>{label}</span>
        <span className="block text-muted text-sm mt-0.5">{desc}</span>
      </span>
      <ChevronRight size={18} className="text-muted shrink-0" aria-hidden />
    </button>
  )
}
