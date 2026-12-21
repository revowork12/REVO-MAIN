import React from 'react'

export type AppSurface = 'customer' | 'admin' | 'default'

export default function AppBackground({
  surface,
  withGrid = false,
  bgImage,
  children,
}: {
  surface: AppSurface
  withGrid?: boolean
  bgImage?: string
  children: React.ReactNode
}) {
  const surfaceClass =
    surface === 'customer'
      ? 'app-surface-customer'
      : surface === 'admin'
        ? 'app-surface-admin'
        : 'app-surface-default'

  return (
    <div
      className={`min-h-screen relative ${surfaceClass}`}
      style={
        bgImage
          ? {
              backgroundColor: '#4A5E28',
              backgroundImage: `url("${bgImage}")`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              backgroundAttachment: 'fixed',
              backgroundRepeat: 'no-repeat',
            }
          : undefined
      }
    >
      {withGrid ? <div className="app-grid-overlay" aria-hidden="true" /> : null}
      <div className="relative z-10">{children}</div>
    </div>
  )
}
