'use client'

import { usePathname } from 'next/navigation'
import { useEffect } from 'react'

export default function RootLayoutClient({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  
  useEffect(() => {
    // Keep the browser UI (address bar) color aligned with the active surface.
    // Surface background is handled by the route layouts via <AppBackground />.
    if (pathname?.startsWith('/customer')) {
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#566B30')
    } else if (pathname?.startsWith('/dashboard') || pathname?.startsWith('/sales') || pathname?.startsWith('/login')) {
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#0f172a')
    } else {
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#0f172a')
    }
  }, [pathname])
  
  return <>{children}</>
}
