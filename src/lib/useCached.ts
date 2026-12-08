'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { api, errorMessage } from '@/lib/client'

const PREFIX = 'gymgen:cache:'

function readCache<T>(url: string): T | undefined {
  try {
    const raw = localStorage.getItem(PREFIX + url)
    return raw ? (JSON.parse(raw) as T) : undefined
  } catch {
    return undefined
  }
}

function writeCache(url: string, data: unknown) {
  try { localStorage.setItem(PREFIX + url, JSON.stringify(data)) } catch { /* storage full or blocked */ }
}

/** Forget cached responses, e.g. on sign-out so the next user never sees them. */
export function clearCache() {
  try {
    Object.keys(localStorage).filter(k => k.startsWith(PREFIX)).forEach(k => localStorage.removeItem(k))
  } catch { /* ignore */ }
}

/**
 * Stale-while-revalidate GET: shows the last response from this device at once,
 * then refetches on mount, when the window regains focus and when the network returns.
 * A background refetch that fails keeps the cached data and does not show an error.
 */
export function useCached<T>(url: string) {
  const [data, setData] = useState<T | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const hasData = useRef(false)

  const revalidate = useCallback(() => {
    return api<T>(url)
      .then(d => {
        hasData.current = true
        setData(d)
        setError(null)
        writeCache(url, d)
      })
      .catch(e => { if (!hasData.current) setError(errorMessage(e)) })
      .finally(() => setLoading(false))
  }, [url])

  useEffect(() => {
    // Reading the device cache is a subscription to an external store, so it happens in the callback below
    Promise.resolve(readCache<T>(url)).then(cached => {
      if (cached !== undefined && !hasData.current) {
        hasData.current = true
        setData(cached)
        setLoading(false)
      }
    })
    revalidate()
    const onFocus = () => { if (document.visibilityState === 'visible') revalidate() }
    window.addEventListener('online', revalidate)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      window.removeEventListener('online', revalidate)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [url, revalidate])

  /** Local change (optimistic update); also updates the device cache. */
  const mutate = useCallback((update: (prev: T | undefined) => T | undefined) => {
    setData(prev => {
      const next = update(prev)
      if (next !== undefined) writeCache(url, next)
      return next
    })
  }, [url])

  const retry = useCallback(() => {
    setError(null)
    setLoading(true)
    revalidate()
  }, [revalidate])

  return { data, error, loading, mutate, retry }
}
