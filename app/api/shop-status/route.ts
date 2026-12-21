import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { validateShopStatus } from '@/lib/validation'

// RSC Security Headers (CVE-2025-55184, CVE-2025-55183 mitigation)
const securityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY', 
  'X-XSS-Protection': '1; mode=block',
  'X-RSC-Protected': 'true',
  'Cache-Control': 'no-store'
}

// GET /api/shop-status - Get current shop status
export async function GET() {
  try {
    const { data, error } = await (supabase as any).rpc('get_shop_status')
    
    if (error) {
      if (process.env.NODE_ENV === 'development') {
        console.error('Shop status GET error:', error)
      }
      return NextResponse.json(
        { error: 'Failed to get shop status' }, 
        { status: 500, headers: securityHeaders }
      )
    }
    
    return NextResponse.json(
      { status: data },
      { headers: securityHeaders }
    )
  } catch (error) {
    if (process.env.NODE_ENV === 'development') {
      console.error('Shop status GET exception:', error)
    }
    return NextResponse.json(
      { error: 'Internal server error' }, 
      { status: 500, headers: securityHeaders }
    )
  }
}

// POST /api/shop-status - Update shop status (admin only)
// SECURITY: Only owners can open/close shop
export async function POST(req: NextRequest) {
  try {
    // SECURITY: Validate owner authentication - CRITICAL operation
    const { validateOwnerAuth } = await import('@/lib/api-auth')
    const { user, error: authError } = await validateOwnerAuth(req)
    
    if (authError || !user) {
      console.warn('[/api/shop-status POST] Unauthorized shop control attempt')
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401, headers: securityHeaders })
    }
    
    // SECURITY FIX: Reduced verbose logging in production
    if (process.env.NODE_ENV === 'development') {
      console.log(`[/api/shop-status] Shop control by: ${user.email}`)
    }
    // Content-Type validation (CVE-2025-55183 protection)
    const contentType = req.headers.get('content-type')
    if (!contentType || !contentType.includes('application/json')) {
      return NextResponse.json(
        { error: 'Invalid Content-Type' },
        { status: 400, headers: securityHeaders }
      )
    }

    const body = await req.json()
    const { status } = body
    
    // Input validation (CVE-2025-55184 protection)
    const validation = validateShopStatus(status)
    if (!validation.isValid) {
      return NextResponse.json(
        { error: validation.error },
        { status: 400, headers: securityHeaders }
      )
    }
    
    if (process.env.NODE_ENV === 'development') {
      console.log('[/api/shop-status] Updating shop status to:', validation.sanitizedValue)
    }
    
    const { data, error } = await (supabase as any).rpc('update_shop_status', {
      new_status: validation.sanitizedValue
    })
    
    if (error) {
      // SECURITY FIX: Don't expose error details to client
      console.error('[API] Shop status POST error:', error)
      return NextResponse.json(
        { error: 'Failed to update shop status' },
        { status: 500, headers: securityHeaders }
      )
    }
    
    if (process.env.NODE_ENV === 'development') {
      console.log('[/api/shop-status] Shop status updated successfully')
      console.log('[/api/shop-status] RPC returned data:', data)

      // Verify the update actually happened
      const { data: verifyData, error: verifyError } = await (supabase as any).rpc('get_shop_status')
      console.log('[/api/shop-status] Verification - Current shop status in DB:', verifyData, 'Error:', verifyError)
    }
    
    let resetSuccess = false
    let resetMessage = ''
    
    // If shop is being opened, reset order numbers
    if (validation.sanitizedValue === 'open') {
      if (process.env.NODE_ENV === 'development') {
        console.log('[/api/shop-status] Shop is OPEN - Calling reset function...')
      }
      
      try {
        const { data: resetData, error: resetError } = await (supabase as any).rpc('reset_order_sequence_on_shop_open')
        
        if (resetError) {
          console.error('❌ [API] Reset failed:', resetError.message)
          resetMessage = `Reset failed: ${resetError.message}`
        } else {
          if (process.env.NODE_ENV === 'development') {
            console.log('[/api/shop-status] Reset successful! Counter reset to 0')
          }
          resetSuccess = true
          resetMessage = 'Order numbers reset to 0. Next order will be #1'
        }
      } catch (err: any) {
        console.error('❌ [API] Exception during reset:', err)
        resetMessage = `Exception: ${err.message}`
      }
    }
    
    return NextResponse.json(
      { 
        success: true, 
        status: data, 
        orderNumbersReset: resetSuccess,
        resetMessage: resetMessage 
      },
      { headers: securityHeaders }
    )
  } catch (error) {
    if (process.env.NODE_ENV === 'development') {
      console.error('Shop status POST exception:', error)
    }
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500, headers: securityHeaders }
    )
  }
}