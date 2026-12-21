import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { validateOwnerAuth } from '@/lib/api-auth'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!supabaseServiceKey) {
  throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured')
}
const supabase = createClient(supabaseUrl, supabaseServiceKey)

// POST /api/shop-status/reset-orders - Reset order numbers when shop opens
// SECURITY: CRITICAL - Only owners can reset order numbers
export async function POST(request: NextRequest) {
  try {
    // SECURITY: Validate owner authentication - CRITICAL operation
    const { user, error: authError } = await validateOwnerAuth(request)
    
    if (authError || !user) {
      console.warn('[/api/shop-status/reset-orders] CRITICAL: Unauthorized reset attempt blocked!')
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }
    
    // SECURITY FIX: Reduced verbose logging in production
    if (process.env.NODE_ENV === 'development') {
      console.log(`🔄 Resetting order numbers... (initiated by: ${user.email})`)
    }

    // Call the database function to reset order sequence
    const { data, error } = await supabase.rpc('reset_order_sequence_on_shop_open')

    if (error) {
      // SECURITY FIX: Don't expose error details to client
      console.error('❌ Error resetting order sequence:', error)
      return NextResponse.json({ 
        success: false, 
        error: 'Failed to reset order sequence' 
      }, { status: 500 })
    }

    console.log('✅ Order numbers reset successfully!')
    
    return NextResponse.json({ 
      success: true, 
      message: 'Order numbers reset to 1. New session started.' 
    })
    
  } catch (error) {
    console.error('❌ Error in reset-orders API:', error)
    return NextResponse.json({ 
      success: false, 
      error: 'Failed to reset order numbers' 
    }, { status: 500 })
  }
}
