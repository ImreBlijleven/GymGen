'use client'
import { useRouter } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'

/**
 * Back link. With `onClick` it steps back inside a flow (e.g. a wizard step);
 * with `href` it navigates; otherwise it uses browser history.
 */
export default function BackButton({ href, onClick, label = 'Back' }: { href?: string; onClick?: () => void; label?: string } = {}) {
  const router = useRouter()
  return (
    <button
      type="button"
      onClick={() => (onClick ? onClick() : href ? router.push(href) : router.back())}
      className="self-start -ml-3 mb-2 min-h-12 sm:min-h-11 pl-1.5 pr-3 inline-flex items-center gap-0.5 rounded-xl text-muted hover:text-fg text-sm font-medium transition-colors"
    >
      <ChevronLeft size={20} aria-hidden />
      {label}
    </button>
  )
}
