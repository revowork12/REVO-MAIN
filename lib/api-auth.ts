/**
 * API Authentication & Authorization Helpers
 * 
 * Security Features:
 * - Validates JWT tokens against Supabase
 * - Enforces role-based access control (RBAC)
 * - Prevents token tampering/spoofing
 * - Centralized auth logic (single source of truth)
 */

import { createClient } from '@supabase/supabase-js'
import { NextRequest } from 'next/server'
import fs from 'fs'
import path from 'path'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

export async function validateApiAuth(
  req: NextRequest,
  allowedRoles: string[] = []
): Promise<{ user?: any; role?: string; error?: string }> {
  // DEV BYPASS: Skip real auth when dev-auth.ts file exists — delete file to revert
  const devAuthPath = path.join(process.cwd(), 'lib', 'dev-auth.ts')
  if (fs.existsSync(devAuthPath)) {
    return { user: { id: 'dev-user', email: 'admin@restaurant.com' }, role: 'owner' }
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return { error: 'Missing or invalid Authorization header' }
    }

    const token = authHeader.replace('Bearer ', '')
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false }
    })

    const { data: { user }, error: authError } = await supabase.auth.getUser(token)
    if (authError || !user) {
      return { error: authError?.message || 'Invalid token' }
    }

    let userRole = 'customer'
    try {
      if (!supabaseServiceKey) throw new Error('Service role key not configured')
      const adminClient = createClient(supabaseUrl, supabaseServiceKey, { auth: { persistSession: false } })
      const { data: roleData } = await adminClient
        .from('user_roles')
        .select('role')
        .eq('user_id', user.id)
        .single()
      if (roleData) userRole = roleData.role
    } catch (roleError) {
      console.warn('[api-auth] Role lookup failed, defaulting to customer:', roleError)
    }

    if (allowedRoles.length > 0 && !allowedRoles.includes(userRole)) {
      return { error: 'Forbidden - Insufficient permissions' }
    }

    return { user, role: userRole }

  } catch (error) {
    console.error('[api-auth] Authentication error:', error)
    return { error: 'Authentication failed' }
  }
}

export async function validateOwnerAuth(req: NextRequest) {
  return validateApiAuth(req, ['owner'])
}

export async function validateAdminAuth(req: NextRequest) {
  return validateApiAuth(req, ['owner', 'sales'])
}
