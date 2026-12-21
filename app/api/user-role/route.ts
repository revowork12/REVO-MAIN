import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// GET - Get current user's role
export async function GET(request: NextRequest) {
  // SECURITY FIX: Removed verbose debug logging (potential information leakage in production)
  
  try {
    // Get token from Authorization header
    const authHeader = request.headers.get('authorization')
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const token = authHeader.replace('Bearer ', '')
    
    // Create Supabase client
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )

    // Verify user with token
    const { data: { user }, error: authError } = await supabase.auth.getUser(token)

    if (authError) {
      // SECURITY FIX: Don't expose specific auth error details to client
      console.error('[user-role] Auth error:', authError.message)
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }
    
    if (!user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    // Fetch user's role
    const { data: roleData, error: roleError } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (roleError) {
      // SECURITY FIX: Don't expose database error details to client
      console.error('[user-role] Database error fetching role:', roleError.message)
      return NextResponse.json({ error: 'Role not found' }, { status: 404 })
    }
    
    if (!roleData) {
      return NextResponse.json({ error: 'Role not found' }, { status: 404 })
    }
    
    return NextResponse.json({ 
      role: roleData.role,
      user_id: user.id,
      email: user.email 
    })
  } catch (error: any) {
    // SECURITY FIX: Don't expose error details or stack traces to client
    console.error('[user-role] Unexpected exception:', error.message)
    return NextResponse.json({ error: 'Failed to check user role' }, { status: 500 })
  }
}
