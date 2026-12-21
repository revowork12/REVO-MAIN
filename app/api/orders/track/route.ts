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
    const { searchParams } = new URL(request.url)
    const orderNumber = searchParams.get('order_number')
    const verificationCode = searchParams.get('verify')

    if (!orderNumber || !verificationCode) {
      return NextResponse.json({ error: 'order_number and verify are required' }, { status: 400 })
    }

    try {
      const demoMod = await import('@/lib/demo-counter-status')
      const demoResponse = demoMod.getDemoTrackResponse(orderNumber, verificationCode)
      if (demoResponse) {
        return NextResponse.json(demoResponse)
      }
    } catch {}

    const supabaseAdmin = getSupabaseAdmin()

    const { data: order, error } = await (supabaseAdmin as any)
      .from('orders')
      .select(`
        *,
        order_items (
          id,
          category_id,
          menu_item_name,
          quantity,
          price_per_item,
          total_price,
          status
        )
      `)
      .eq('order_number', orderNumber.toString())
      .eq('verification_code', verificationCode.toString())
      .single()

    if (error || !order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    }

    const orderItems = order.order_items || []

    const categoryIds = Array.from(new Set((orderItems || []).map((i: any) => i.category_id).filter(Boolean)))

    const { data: categories } = await (supabaseAdmin as any)
      .from('categories')
      .select('id, name')
      .in('id', categoryIds.length > 0 ? categoryIds : ['none'])

    const catMap = new Map<number, string>((categories || []).map((c: any) => [c.id, c.name]))

    const { data: counterStatuses } = await (supabaseAdmin as any)
      .from('counter_status')
      .select('*')
      .eq('order_id', order.id)
      .in('category_id', categoryIds.length > 0 ? categoryIds : ['none'])

    const counterStatusMap = new Map<number, any>()
    for (const cs of counterStatuses || []) {
      counterStatusMap.set(cs.category_id, cs)
    }

    const stationGroupMap = new Map<string, any>()

    for (const item of orderItems) {
      const catId: number = item.category_id
      const catName: string = catMap.get(catId) || 'Unknown'

      const counterStatus = counterStatusMap.get(catId)
      const effectiveStatus = counterStatus?.status || item.status || 'pending'
      const counterTimestamp = counterStatus?.updated_at || item.updated_at || item.created_at || order.created_at

      const timeStr = new Date(counterTimestamp).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      })

      const status = effectiveStatus.toUpperCase()
      const progress = effectiveStatus === 'ready' || effectiveStatus === 'completed' ? 100 : effectiveStatus === 'preparing' ? 50 : 10

      const key = `cat_${catId}`
      const existing = stationGroupMap.get(key)
      if (existing) {
        const statusOrder: Record<string, number> = { 'PENDING': 0, 'PREPARING': 1, 'READY': 2, 'COMPLETED': 3 }
        if (statusOrder[status] > statusOrder[existing.status]) {
          existing.status = status
          existing.progress = progress
          existing.timestamp = timeStr
        }
      } else {
        stationGroupMap.set(key, {
          station_id: key,
          station_name: catName,
          category_name: catName,
          category_id: String(catId),
          status,
          timestamp: timeStr,
          progress,
          preparing_orders: [],
          ready_orders: [],
        })
      }
    }

    const groupedStations = Array.from(stationGroupMap.values())

    return NextResponse.json({
      order_id: order.id,
      order_number: order.order_number,
      verification_code: order.verification_code,
      restaurant_name: 'RESTAURANT',
      restaurant_timing: 'WED - MON, 5pm Onwards',
      date: new Date(order.created_at).toLocaleDateString('en-IN'),
      time: new Date(order.created_at).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }),
      items: orderItems.map((i: any) => ({
        name: i.menu_item_name || 'Unknown',
        qty: i.quantity || 0,
        price: i.price_per_item || 0,
        total: i.total_price || 0,
      })),
      grand_total: order.total_amount || 0,
      stations: groupedStations,
      all_ready: groupedStations.every((s: any) => s.status === 'READY'),
      session_id: `sess_${order.id}`,
    })
  } catch (error) {
    console.error('Track API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
