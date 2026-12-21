'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from './supabase'
import type { User, Session } from '@supabase/supabase-js'

interface AuthContextType {
  user: User | null
  session: Session | null
  loading: boolean
  signIn: (emailOrUsername: string, password: string) => Promise<{ error?: any }>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [isDevMode, setIsDevMode] = useState(false)

  useEffect(() => {
    let mounted = true

    async function init() {
      try {
        const res = await fetch('/api/dev-auth')
        const data = await res.json()
        if (!mounted) return

        if (data.enabled) {
          setIsDevMode(true)
          setLoading(false)
          return
        }
      } catch {
        // dev-auth API not available, fall through to real auth
      }

      setIsDevMode(false)

      if (!supabase) {
        setLoading(false)
        return
      }

      const { data: { session: existingSession } } = await supabase.auth.getSession()
      if (!mounted) return

      if (existingSession) {
        setSession(existingSession)
        setUser(existingSession.user)
      }

      const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, newSession) => {
        if (!mounted) return
        setSession(newSession)
        setUser(newSession?.user ?? null)
      })

      setLoading(false)

      return () => {
        subscription?.unsubscribe()
      }
    }

    init()
    return () => { mounted = false }
  }, [])

  const signIn = async (email: string, password: string) => {
    if (isDevMode) {
      try {
        const res = await fetch('/api/dev-auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        })
        const data = await res.json()

        if (!res.ok) {
          return { error: { message: data.error || 'Invalid credentials' } }
        }

        setUser(data.user as any)
        setSession({ access_token: 'dev-token', refresh_token: 'dev-refresh' } as any)
        return { error: null }
      } catch {
        return { error: { message: 'Authentication failed' } }
      }
    }

    if (!supabase) return { error: { message: 'Supabase not configured' } }

    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) return { error }
      if (data?.user && data?.session) {
        setUser(data.user)
        setSession(data.session)
        return { error: null }
      }
      return { error: { message: 'Authentication failed' } }
    } catch (err: any) {
      return { error: { message: err?.message || 'Authentication error occurred' } }
    }
  }

  const signOut = async () => {
    if (!isDevMode && supabase) {
      await supabase.auth.signOut()
    }
    setUser(null)
    setSession(null)
  }

  return (
    <AuthContext.Provider value={{ user, session, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
