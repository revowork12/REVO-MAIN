import React from 'react'

import { getAdminTheme } from '@/lib/adminTheme'

/**
 * Reusable admin card wrapper.
 * Keeps the exact same theme-dependent background/border/shadow while allowing
 * callers to supply spacing/layout classes.
 */
export default function AdminCard({
  isDarkTheme,
  className = '',
  children,
}: {
  isDarkTheme: boolean
  className?: string
  children: React.ReactNode
}) {
  const t = getAdminTheme(isDarkTheme)

  return (
    <div className={`${t.cardBg} border ${t.cardBorder} ${t.cardShadow} ${className}`.trim()}>
      {children}
    </div>
  )
}
