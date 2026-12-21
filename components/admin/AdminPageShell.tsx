import React from 'react'

import { getAdminTheme } from '@/lib/adminTheme'

/**
 * Lightweight wrapper for admin pages to apply the page background class.
 * (The outer background color is still provided by AppBackground(surface="admin") in the layout,
 * but many pages also use an internal bgColor class for light mode.
 */
export default function AdminPageShell({
  isDarkTheme,
  className = '',
  children,
}: {
  isDarkTheme: boolean
  className?: string
  children: React.ReactNode
}) {
  const t = getAdminTheme(isDarkTheme)
  return <div className={`min-h-screen ${t.bgColor} ${className}`.trim()}>{children}</div>
}
