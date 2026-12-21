import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!
const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey)

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const dateFilter = searchParams.get('date') || 'today'

    // Calculate date range
    let startDate: Date
    const endDate = new Date()

    switch (dateFilter) {
      case 'today':
        startDate = new Date()
        startDate.setHours(0, 0, 0, 0)
        break
      case 'week':
        startDate = new Date()
        startDate.setDate(startDate.getDate() - 7)
        break
      case 'month':
        startDate = new Date()
        startDate.setMonth(startDate.getMonth() - 1)
        break
      default:
        startDate = new Date()
        startDate.setHours(0, 0, 0, 0)
    }

    // Get order type counts
    const { data: orderTypeCounts, error } = await supabaseAdmin
      .from('orders')
      .select('order_type')
      .gte('created_at', startDate.toISOString())
      .lte('created_at', endDate.toISOString())
      .in('status', ['pending', 'preparing', 'ready', 'collected', 'completed'])

    if (error) {
      console.error('Error fetching order type counts:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    // Count dine_in and take_away
    const dineInCount = orderTypeCounts?.filter(o => o.order_type === 'dine_in').length || 0
    const takeAwayCount = orderTypeCounts?.filter(o => o.order_type === 'take_away').length || 0
    const totalOrders = orderTypeCounts?.length || 0

    return NextResponse.json({
      dineIn: dineInCount,
      takeAway: takeAwayCount,
      total: totalOrders,
      dateFilter
    })
  } catch (error) {
    console.error('Error in order-types API:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
