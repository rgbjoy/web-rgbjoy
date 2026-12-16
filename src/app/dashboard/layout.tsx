import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import Dashboard from './Dashboard'

export const metadata: Metadata = { robots: { index: false, follow: false } }

// Keep the authenticated editors mounted while navigating between sections.
export default function DashboardLayout({ children }: { children: ReactNode }) {
  return <Dashboard>{children}</Dashboard>
}
