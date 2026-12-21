// Middleware authentication utilities for server-side auth checks
import { NextRequest } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Initialize Supabase client for server-side operations
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!

let supabaseAdmin: ReturnType<typeof createClient> | null = null

// Lazy initialization to avoid issues if env vars are not available
function getSupabaseAdmin() {
  if (!supabaseAdmin && supabaseUrl && supabaseServiceKey) {
    supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    })
  }
  return supabaseAdmin
}

/**
 * Extract JWT token from request cookies or headers
 */
export function getTokenFromRequest(req: NextRequest): string | null {
  // Try to get token from Authorization header first
  const authHeader = req.headers.get('Authorization')
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.substring(7)
  }

  // Try to get token from cookies (Supabase stores auth token in cookies)
  const cookies = req.cookies
  
  // Try multiple cookie patterns that Supabase might use
  const cookiePatterns = [
    'sb-xyblvhgohsaiktpvfect-auth-token',
    'sb-auth-token',
    'supabase-auth-token',
    'supabase.auth.token',
  ]
  
  // First, try exact cookie names
  for (const name of cookiePatterns) {
    const cookieValue = cookies.get(name)
    if (cookieValue?.value) {
      try {
        // Supabase stores the token as a JSON object in the cookie
        const parsed = JSON.parse(cookieValue.value)
        if (parsed.access_token) {
          console.log('[middleware-auth] Found token in cookie:', name)
          return parsed.access_token
        }
      } catch {
        // If not JSON, treat as direct token
        console.log('[middleware-auth] Found direct token in cookie:', name)
        return cookieValue.value
      }
    }
  }
  
  // Fallback: Check all cookies for anything that looks like a Supabase token
  const allCookies = cookies.getAll()
  console.log('[middleware-auth] Available cookies:', allCookies.map(c => c.name).join(', '))
  
  for (const cookie of allCookies) {
    if (cookie.name.includes('auth') || cookie.name.includes('supabase') || cookie.name.includes('sb-')) {
      try {
        const parsed = JSON.parse(cookie.value)
        if (parsed.access_token) {
          console.log('[middleware-auth] Found token in cookie (fallback):', cookie.name)
          return parsed.access_token
        }
      } catch {
        // Not JSON, continue
      }
    }
  }

  console.warn('[middleware-auth] No auth token found in cookies')
  return null
}

/**
 * Verify JWT token and return user information
 */
export async function verifyToken(token: string): Promise<{ 
  valid: boolean
  userId?: string
  email?: string
}> {
  try {
    const admin = getSupabaseAdmin()
    if (!admin) {
      console.error('[middleware-auth] Supabase admin client not initialized')
      return { valid: false }
    }

    // Verify the JWT token
    const { data, error } = await admin.auth.getUser(token)

    if (error || !data.user) {
      console.warn('[middleware-auth] Token verification failed:', error?.message)
      return { valid: false }
    }

    return {
      valid: true,
      userId: data.user.id,
      email: data.user.email,
    }
  } catch (error) {
    console.error('[middleware-auth] Token verification error:', error)
    return { valid: false }
  }
}

/**
 * Check if user has the required role
 */
export async function checkUserRole(
  token: string,
  requiredRole: 'owner' | 'sales'
): Promise<{ authorized: boolean; role?: string }> {
  try {
    const admin = getSupabaseAdmin()
    if (!admin) {
      return { authorized: false }
    }

    // Get user from token
    const { data: userData, error: userError } = await admin.auth.getUser(token)
    if (userError || !userData.user) {
      return { authorized: false }
    }

    // Query user_roles table to get role
    const { data: roleData, error: roleError } = await admin
      .from('user_roles')
      .select('role')
      .eq('user_id', userData.user.id)
      .single()

    if (roleError || !roleData) {
      console.warn('[middleware-auth] Role check failed:', roleError?.message)
      return { authorized: false }
    }

    const userRole = (roleData as { role: string }).role

    // Check authorization
    if (requiredRole === 'owner') {
      return { authorized: userRole === 'owner', role: userRole }
    } else if (requiredRole === 'sales') {
      // Sales can access if they have 'sales' or 'owner' role
      return { 
        authorized: userRole === 'sales' || userRole === 'owner', 
        role: userRole 
      }
    }

    return { authorized: false, role: userRole }
  } catch (error) {
    console.error('[middleware-auth] Role check error:', error)
    return { authorized: false }
  }
}
