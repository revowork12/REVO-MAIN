'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/auth-context'
import AppBackground from '@/components/ui/AppBackground'

export default function SalesLoginPage() {
  const router = useRouter()

  useEffect(() => {
    window.location.href = '/sales'
  }, [])

  return (
    <AppBackground surface="admin">
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4"></div>
          <p className="text-slate-400">Redirecting to sales dashboard...</p>
        </div>
      </div>
    </AppBackground>
  )
}
