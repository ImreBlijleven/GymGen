'use client'

import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { DumbbellLogo } from '@/components/DumbbellLogo'

// Supabase requires an email internally — we use a fixed domain so users only ever see a username
const toEmail = (username: string) => `${username.toLowerCase().trim()}@gymgen.app`

export default function AuthForm() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const supabase = createClient()
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: toEmail(username),
      password,
    })

    if (signInError) {
      setError('Incorrect username or password.')
      setLoading(false)
    }
    // On success the onAuthStateChange listener in page.tsx picks up the session automatically
  }

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-3 mb-2">
          <DumbbellLogo size={30} />
          <h1 className="font-display text-5xl font-extrabold uppercase tracking-wide leading-none text-fg">GymGen</h1>
        </div>
        <p className="text-muted text-sm mb-8">More gym. Less guessing.</p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label htmlFor="username" className="block text-sm font-semibold text-fg mb-2">Username</label>
            <input
              id="username"
              type="text"
              required
              autoFocus
              autoComplete="username"
              autoCapitalize="none"
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="your username"
              className="w-full bg-surface border border-line-strong rounded-xl px-4 py-3 text-fg placeholder:text-muted focus:border-accent transition-colors"
            />
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-semibold text-fg mb-2">Password</label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-surface border border-line-strong rounded-xl pl-4 pr-14 py-3 text-fg placeholder:text-muted focus:border-accent transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                className="absolute right-0 top-1/2 -translate-y-1/2 w-12 h-12 inline-flex items-center justify-center rounded-xl text-muted hover:text-fg"
              >
                {showPassword ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
              </button>
            </div>
          </div>
          {error && <p role="alert" className="text-danger text-sm">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="min-h-12 bg-accent hover:bg-accent-hover disabled:opacity-50 disabled:cursor-not-allowed text-on-accent font-semibold rounded-xl py-3 transition-colors"
          >
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  )
}
