'use client'

import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import BackButton from '@/components/BackButton'
import { Button, ErrorNote, GeneratingScreen } from '@/components/ui'
import { generateAndStore, errorMessage, modKeyLabel } from '@/lib/client'

const MAX_LENGTH = 500 // matches the server limit in /api/generate

const EXAMPLES = [
  'Something quick for my upper body, I only have 20 minutes',
  'A challenging leg day with no equipment',
  'Light full body workout to recover from yesterday',
]

export default function ChatPage() {
  const router = useRouter()
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [mod, setMod] = useState('Ctrl')
  useEffect(() => { queueMicrotask(() => setMod(modKeyLabel())) }, [])

  async function submit() {
    if (!message.trim()) return
    setLoading(true)
    setError(null)
    try {
      const id = await generateAndStore({ mode: 'chat', message }, 'chat')
      router.push(`/workout/${id}/overview`)
    } catch (e) {
      setError(errorMessage(e))
      setLoading(false)
    }
  }

  if (loading) return <GeneratingScreen title="Building your workout" />

  const remaining = MAX_LENGTH - message.length

  return (
    <main className="flex-1 flex flex-col max-w-lg mx-auto w-full px-4 pt-4 pb-safe">
      <BackButton href="/" />
      <h1 className="font-display text-4xl font-extrabold uppercase leading-none tracking-wide text-fg mb-2">What kind of workout?</h1>
      <p className="text-muted mb-6 text-sm">Describe it in your own words, or start from an example.</p>

      {error && <ErrorNote message={error} onRetry={submit} />}

      <div className="flex flex-col gap-2 mb-6">
        {EXAMPLES.map(ex => (
          <button
            key={ex}
            type="button"
            onClick={() => { setMessage(ex); textareaRef.current?.focus() }}
            className="text-left text-sm text-fg/85 hover:text-fg px-4 py-3 min-h-12 rounded-xl bg-surface border border-line hover:border-accent/40 transition-colors"
          >
            &ldquo;{ex}&rdquo;
          </button>
        ))}
      </div>

      <form onSubmit={e => { e.preventDefault(); submit() }} className="flex flex-col gap-2 mt-auto">
        <label htmlFor="chat-message" className="text-sm text-muted">Your workout</label>
        <textarea
          id="chat-message"
          ref={textareaRef}
          value={message}
          onChange={e => setMessage(e.target.value.slice(0, MAX_LENGTH))}
          placeholder="E.g. 30 minute push day at home…"
          rows={3}
          aria-describedby="chat-count"
          className="w-full bg-surface border border-line-strong rounded-xl px-4 py-3 text-fg placeholder:text-muted focus:border-accent resize-none transition-colors"
          onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); if (!e.nativeEvent.isComposing && !e.repeat) submit() } }}
        />
        <p id="chat-count" className="text-xs text-muted flex justify-between gap-2">
          {/* Shortcut hint only where a keyboard is likely (fine pointer) */}
          <span className="hidden [@media(pointer:fine)]:inline"><kbd className="font-sans">{mod}</kbd> + <kbd className="font-sans">Enter</kbd> to generate</span>
          <span className={`ml-auto tabular ${remaining < 50 ? 'text-accent' : ''}`}>{remaining} characters left</span>
        </p>
        <Button type="submit" disabled={!message.trim()} className="w-full" aria-keyshortcuts="Control+Enter Meta+Enter" title={`${mod}+Enter`}>Generate Workout</Button>
      </form>
    </main>
  )
}
