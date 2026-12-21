import { NextRequest, NextResponse } from 'next/server'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ station: string }> }
) {
  const { station } = await params

  try {
    const kdsMod = await import('@/lib/demo-kds-data')
    const orders = kdsMod.getDemoKDSOrders(station)
    if (orders.length > 0) {
      let counterStatuses: Record<string, any[]> = {}
      try {
        const csMod = await import('@/lib/demo-counter-status')
        for (const order of orders) {
          counterStatuses[order.id] = csMod.getDemoCounterStatusesForKDSOrder(order.id)
        }
      } catch {}
      return NextResponse.json({ orders, counterStatuses })
    }
  } catch (e) {
    console.error('KDS demo load error:', e)
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!supabaseUrl) {
    return NextResponse.json({ orders: [] })
  }

  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  const { createClient } = await import('@supabase/supabase-js')
  const supabase = createClient(supabaseUrl, supabaseAnonKey)

  const [stationsRes, catsRes, itemsRes, menuRes] = await Promise.all([
    supabase.from('kds_stations').select('id, name'),
    supabase.from('station_categories').select('station_id, category_id'),
    supabase.from('order_items').select('id, order_number, menu_item_id, menu_item_name, quantity, status, created_at, order_type'),
    supabase.from('menu_items').select('id, category_id'),
  ])

  const kdsStations = (stationsRes.data || []) as { id: string; name: string }[]
  const stationCats = (catsRes.data || []) as { station_id: string; category_id: string }[]
  const activeItems = (itemsRes.data || []) as any[]
  const menuItems = (menuRes.data || []) as { id: number; category_id: string }[]

  const stationId = kdsStations.find(
    s => s.id === station || s.name.toLowerCase().includes(station.replace('-', ' '))
  )?.id

  if (!stationId) {
    return NextResponse.json({ orders: [] })
  }

  const stationCategoryIds = stationCats
    .filter(sc => sc.station_id === stationId)
    .map(sc => sc.category_id)

  const stationMenuItemIds = menuItems
    .filter(mi => stationCategoryIds.includes(mi.category_id))
    .map(mi => mi.id)

  const orders = activeItems
    .filter(item => stationMenuItemIds.includes(item.menu_item_id))
    .filter(item => item.status !== 'completed' && item.status !== 'cancelled')
    .map(item => ({
      id: `kds-${item.id}`,
      orderNumber: item.order_number,
      orderType: (item.order_type || 'DINE IN').toUpperCase(),
      items: [{ id: `kds-item-${item.id}`, name: item.menu_item_name, quantity: item.quantity }],
      status: item.status.toUpperCase(),
      createdAt: item.created_at,
    }))

  return NextResponse.json({ orders })
}
