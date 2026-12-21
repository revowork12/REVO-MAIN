import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

function getSupabaseAdmin() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseServiceKey) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured')
  return createClient(supabaseUrl, supabaseServiceKey)
}

export async function GET(request: NextRequest) {
  try {
    const supabaseAdmin = getSupabaseAdmin()
    const { searchParams } = new URL(request.url)
    const orderId = searchParams.get('order')

    if (orderId) {
      const { data: order, error: orderError } = await (supabaseAdmin as any)
        .from('orders')
        .select(`
          id,
          order_number,
          status,
          created_at,
          order_items (
            id,
            menu_item_name,
            quantity,
            status
          )
        `)
        .eq('id', Number(orderId))
        .not('status', 'in', '("completed","cancelled")')
        .maybeSingle()

      if (orderError || !order) {
        return NextResponse.json({ order: null, items: [], elapsed: null }, { status: 200 })
      }

      const items = (order.order_items || []).map((i: any) => ({
        id: i.id,
        name: i.menu_item_name || 'Unknown',
        qty: i.quantity || 1,
        status: i.status || 'pending',
      }))

      const elapsedMs = Date.now() - new Date(order.created_at).getTime()
      const elapsedMin = Math.floor(elapsedMs / 60000)

      return NextResponse.json({
        order: {
          id: order.id,
          orderNumber: order.order_number,
          status: order.status,
        },
        items,
        elapsed: elapsedMin < 1 ? 'Just now' : `${elapsedMin} min`,
      })
    }

    const { data: orders, error } = await (supabaseAdmin as any)
      .from('orders')
      .select(`
        id,
        order_number,
        status,
        created_at,
        order_items (
          id,
          menu_item_name,
          quantity,
          status
        )
      `)
      .eq('order_type', 'dine_in')
      .not('status', 'in', '("completed","cancelled")')
      .order('created_at', { ascending: false })

    if (error) {
      return NextResponse.json({ error: 'Failed to fetch waiter data' }, { status: 500 })
    }

    const tables = (orders || []).map((order: any) => {
      const items = (order.order_items || []).map((i: any) => ({
        id: i.id,
        name: i.menu_item_name || 'Unknown',
        qty: i.quantity || 1,
        status: i.status || 'pending',
      }))

      const elapsedMs = Date.now() - new Date(order.created_at).getTime()
      const elapsedMin = Math.floor(elapsedMs / 60000)
      const hasPendingOrPreparing = items.some((i: any) => i.status === 'pending' || i.status === 'preparing')

      return {
        id: order.id,
        name: `Order #${order.order_number}`,
        status: hasPendingOrPreparing ? 'preparing' : 'occupied',
        items,
        elapsed: elapsedMin < 1 ? 'Just now' : `${elapsedMin} min`,
      }
    })

    return NextResponse.json({ tables })
  } catch (error) {
    console.error('Waiter API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const supabaseAdmin = getSupabaseAdmin()
    const body = await request.json()
    const { itemId } = body

    if (!itemId) {
      return NextResponse.json({ error: 'itemId is required' }, { status: 400 })
    }

    const { error } = await (supabaseAdmin as any)
      .from('order_items')
      .update({ status: 'ready' })
      .eq('id', itemId)

    if (error) {
      console.error('Failed to mark item as ready:', error)
      return NextResponse.json({ error: 'Failed to update item status' }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Waiter PATCH error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
