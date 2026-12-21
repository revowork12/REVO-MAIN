import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

// Helper function to fetch a single order for customer receipt
async function getSingleOrder(orderNumber: string, verificationNumber: string) {
  try {
    const { createClient } = await import('@supabase/supabase-js')
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey)

    // Fetch the order
    const { data: order, error: orderError } = await supabaseAdmin
      .from('orders')
      .select('*')
      .eq('order_number', parseInt(orderNumber))
      .eq('verification_code', verificationNumber)
      .single()

    if (orderError || !order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    }

    // Fetch order items
    const { data: items, error: itemsError } = await supabaseAdmin
      .from('order_items')
      .select('*')
      .eq('order_id', order.id)

    if (itemsError) {
      console.error('Error fetching order items:', itemsError)
    }

    return NextResponse.json({
      order: {
        ...order,
        items: items || []
      }
    })
  } catch (error) {
    console.error('Error fetching single order:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// GET /api/orders - Fetch orders with proper format using new schema
// SECURITY: Only admin can view all orders, OR customer can view single order with verification
export async function GET(request: NextRequest) {
  try {
    // Check if this is a single order request (customer receipt generation)
    const { searchParams } = new URL(request.url)
    const orderNumber = searchParams.get('orderNumber')
    const verificationNumber = searchParams.get('verificationNumber')
    
    // CRITICAL DEBUG: Log what we received
    console.log('🔍 API DEBUG - Received params:', {
      orderNumber,
      verificationNumber,
      type_orderNum: typeof orderNumber,
      type_verification: typeof verificationNumber,
      isNull_orderNum: orderNumber === null,
      isNull_verification: verificationNumber === null,
      isEmpty_orderNum: orderNumber === '',
      isEmpty_verification: verificationNumber === '',
      fullUrl: request.url
    })
    
    // If orderNumber and verificationNumber provided, return single order (no auth required)
    if (orderNumber && verificationNumber) {
      console.log('✅ Both params present, fetching single order')
      return await getSingleOrder(orderNumber, verificationNumber)
    }

    // If missing params, return 400 (do not require auth)
    if (orderNumber || verificationNumber) {
      console.log('⚠️ Partial params - one is missing')
      return NextResponse.json({ error: 'Missing orderNumber or verificationNumber' }, { status: 400 })
    }
    
    console.log('🔒 No params provided, requiring admin auth')
    
    // Otherwise, require admin authentication for all orders
    const { validateAdminAuth } = await import('@/lib/api-auth')
    const { user, error: authError } = await validateAdminAuth(request)
    
    if (authError || !user) {
      console.warn('[/api/orders GET] Unauthorized access to all orders')
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }

    try {
      const demoMod = await import('@/lib/demo-counter-status')
      return NextResponse.json(demoMod.getDemoOrdersForDashboard())
    } catch {}

    if (!supabase) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 })
    }

    // SECURITY: Use service role for DB reads (RLS will block anon server client)
    const { createClient } = await import('@supabase/supabase-js')
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

    if (!supabaseServiceKey) {
      console.error('[/api/orders GET] CRITICAL: Service role key not configured!')
      return NextResponse.json({ error: 'Server configuration error' }, { status: 500 })
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey)

    // Dashboard should only show active orders (exclude completed)
    const { data: orders, error: ordersError } = await supabaseAdmin
      .from('orders')
      .select('*')
      .neq('status', 'completed')
      .order('created_at', { ascending: false })

    if (ordersError) {
      console.error('Error fetching orders:', ordersError)
      return NextResponse.json({ error: ordersError.message }, { status: 500 })
    }

    const orderIds = (orders || []).map((o: any) => o.id)

    const { data: orderItems, error: itemsError } = orderIds.length
      ? await supabaseAdmin
          .from('order_items')
          .select('*')
          .in('order_id', orderIds)
      : { data: [], error: null }

    if (itemsError) {
      console.error('Error fetching order items:', itemsError)
      return NextResponse.json({ error: itemsError.message }, { status: 500 })
    }

    return NextResponse.json({ orders, orderItems })
  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/orders - Create new order with simple schema
// SECURITY: Uses service role to bypass RLS (customers don't authenticate)
export async function POST(request: NextRequest) {
  try {
    // SECURITY: Use service role for order creation (public endpoint, no auth required)
    const { createClient } = await import('@supabase/supabase-js')
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    
    if (!supabaseServiceKey) {
      console.error('[/api/orders POST] CRITICAL: Service role key not configured!')
      return NextResponse.json({ error: 'Server configuration error' }, { status: 500 })
    }
    
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey)

    const body = await request.json()
    const { items, customerInfo, totalAmount, orderType } = body

    // Get the next sequential order number from counter (resets when shop opens)
    const { data: nextNum, error: counterError } = await supabaseAdmin
      .rpc('get_next_order_number')

    if (counterError) {
      console.error('Error getting order number:', counterError)
      return NextResponse.json({ error: 'Failed to generate order number' }, { status: 500 })
    }

    const orderNumber = String(nextNum) // Sequential: "1", "2", "3", etc.
    const verificationCode = Math.floor(1000 + Math.random() * 9000).toString() // Random 4-digit: "1234", "5678"
    
    // Create order with IST timestamp stored directly
    const now = new Date()
    const istOffset = 5.5 * 60 * 60 * 1000
    const istTime = new Date(now.getTime() + istOffset)
    
    const { data: order, error: orderError } = await supabaseAdmin
      .from('orders')
      .insert([{
        order_number: orderNumber,
        verification_code: verificationCode,
        customer_name: customerInfo?.name || 'Anonymous',
        customer_phone: customerInfo?.phone || null,
        total_amount: parseFloat(totalAmount),
        status: 'pending',
        order_type: orderType || 'dine_in', // Add order type (default to dine_in)
        created_at: istTime.toISOString() // Store IST time directly
      }])
      .select()
      .single()

    if (orderError) {
      console.error('Order creation error:', orderError)
      return NextResponse.json({ error: orderError.message }, { status: 500 })
    }

    // Create order items with all required fields
    const orderItems = items.map((item: any) => {
      const pricePerItem = parseFloat(item.price)
      const quantity = parseInt(item.quantity)
      const totalPrice = pricePerItem * quantity
      
      return {
        order_id: (order as any).id,
        order_number: orderNumber,
        verification_code: verificationCode,
        menu_item_name: item.name,
        price_per_item: pricePerItem,
        quantity: quantity,
        total_price: totalPrice,
        status: 'pending'
      }
    })

    const { data: insertedItems, error: itemsError } = await supabaseAdmin
      .from('order_items')
      .insert(orderItems)
      .select()

    if (itemsError) {
      console.error('Order items creation error:', itemsError)
      return NextResponse.json({ error: itemsError.message }, { status: 500 })
    }

    // Return order with order number and verification code
    return NextResponse.json({ 
      order: {
        ...order,
        order_number: orderNumber,
        verification_code: verificationCode
      }
    })
  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// PATCH /api/orders - Update order status
// SECURITY: Only admin can update orders
export async function PATCH(request: NextRequest) {
  try {
    // SECURITY: Validate admin authentication
    const { validateAdminAuth } = await import('@/lib/api-auth')
    const { user, error: authError } = await validateAdminAuth(request)
    
    if (authError || !user) {
      console.warn('[/api/orders PATCH] Unauthorized order update attempt')
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { orderId, status, paymentStatus } = body

    // CRITICAL FIX: Use orderId (unique) instead of orderNumber (not unique!)
    // SECURITY: Input validation
    if (!orderId || typeof orderId !== 'string') {
      return NextResponse.json({ error: 'Invalid order ID' }, { status: 400 })
    }

    // SECURITY: Validate status value (whitelist)
    const allowedStatuses = ['pending', 'preparing', 'ready', 'collected', 'completed']
    if (status && !allowedStatuses.includes(status)) {
      return NextResponse.json({ error: 'Invalid status value' }, { status: 400 })
    }

    // SECURITY FIX: Reduced verbose logging in production
    if (process.env.NODE_ENV === 'development') {
      console.log(`[/api/orders PATCH] User ${user.email} updating order ID ${orderId} status: ${status}, payment: ${paymentStatus}`)
    }

    // SECURITY: Use service role client for backend operations
    const { createClient } = await import('@supabase/supabase-js')
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    
    // SECURITY: Validate service key exists
    if (!supabaseServiceKey) {
      console.error('[/api/orders PATCH] CRITICAL: Service role key not configured!')
      return NextResponse.json({ error: 'Server configuration error' }, { status: 500 })
    }
    
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey)

    // Build update payload
    const updateData: Record<string, any> = {
      updated_at: new Date().toISOString()
    }
    if (status) updateData.status = status
    if (paymentStatus) updateData.payment_status = paymentStatus

    // CRITICAL FIX: Update order using unique ID, not order_number!
    const { error: orderError, data } = await supabaseAdmin
      .from('orders')
      .update(updateData)
      .eq('id', orderId)
      .select()

    if (orderError) {
      // SECURITY FIX: Don't expose database error details to client
      console.error('[/api/orders PATCH] Order update failed:', orderError)
      return NextResponse.json({ error: 'Failed to update order' }, { status: 500 })
    }

    // SECURITY: Also update order_items status to match (data consistency)
    // CRITICAL FIX: Use order_id (foreign key) instead of order_number
    if (status) {
      const { error: itemsError } = await supabaseAdmin
        .from('order_items')
        .update({ status: status })
        .eq('order_id', orderId)

      if (itemsError) {
        console.error('[/api/orders PATCH] Order items update failed:', itemsError)
      }
    }

    return NextResponse.json({ 
      success: true, 
      message: 'Order updated',
      order: data?.[0]
    })

  } catch (error) {
    console.error('[/api/orders PATCH] Unexpected error:', error)
    return NextResponse.json(
      { error: 'Failed to update order' },
      { status: 500 }
    )
  }
}