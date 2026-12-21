import AppBackground from '@/components/ui/AppBackground'
import type { CSSProperties, ReactNode } from 'react'

// Customer-only theme override — RESTAURANT
// - Primary/background: #566B30 (Olive Green)
// - Secondary/cream: #F8FCEE (Light Cream)
// - Accent: #000000 (Black)
export default function CustomerLayout({
  children,
}: {
  children: ReactNode
}) {
  return (
    <div
      style={
        {
          // Theme tokens (used by theme-* utility classes)
          ['--theme-primary' as any]: '#566B30',
          ['--theme-secondary' as any]: '#F8FCEE',
          ['--theme-accent' as any]: '#000000',
        } as CSSProperties
      }
    >
      <AppBackground surface="customer" bgImage="/download (7).jpg">
        {children}
      </AppBackground>
    </div>
  )
}
