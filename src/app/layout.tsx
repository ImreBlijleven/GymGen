import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import { Toaster } from '@/components/Toaster'
import './globals.css'

// Condensed athletic display face for headings, counters and timers (self-hosted, variable weight)
const bigShoulders = localFont({
  src: './fonts/big-shoulders-display-latin.woff2',
  weight: '100 900',
  variable: '--font-big-shoulders',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'GymGen',
  description: 'AI-powered workout generator',
  manifest: '/manifest.json',
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'GymGen' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover', // content may extend under the notch; globals.css pads with safe-area insets
  themeColor: '#0e0b08', // = --canvas (metadata cannot read CSS variables)
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`h-full ${bigShoulders.variable}`}>
      <body className="min-h-full flex flex-col antialiased">
        <Toaster>{children}</Toaster>
      </body>
    </html>
  )
}
