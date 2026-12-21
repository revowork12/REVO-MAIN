import { NextResponse } from 'next/server'

export async function GET() {
  try {
    const { getDemoStationData } = await import('@/lib/demo-station-data')
    const data = getDemoStationData()
    if (data && data.length > 0) {
      return NextResponse.json({ stations: data })
    }
  } catch {}

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  const { createClient } = await import('@supabase/supabase-js')
  const supabase = createClient(supabaseUrl, supabaseAnonKey)

  const [stationsRes, catsRes, itemsRes, menuRes] = await Promise.all([
    supabase.from('kds_stations').select('id, name'),
    supabase.from('station_categories').select('station_id, category_id'),
    supabase.from('order_items').select('menu_item_id, status, quantity'),
    supabase.from('menu_items').select('id, category_id'),
  ])

  const kdsStations = (stationsRes.data || []) as { id: string; name: string }[]
  const stationCats = (catsRes.data || []) as { station_id: string; category_id: string }[]
  const activeItems = (itemsRes.data || []) as { menu_item_id: number; status: string; quantity: number }[]
  const menuItems = (menuRes.data || []) as { id: number; category_id: string }[]

  const catToStation = new Map<string, string>(
    stationCats.map(sc => [sc.category_id, sc.station_id])
  )
  const stationNameMap = new Map<string, string>(
    kdsStations.map(s => [s.id, s.name])
  )
  const itemCatMap = new Map<number, string>(
    menuItems.map(mi => [mi.id, mi.category_id])
  )

  const stationCounts = new Map<string, { pending: number; preparing: number; ready: number }>()
  for (const station of kdsStations) {
    stationCounts.set(station.id, { pending: 0, preparing: 0, ready: 0 })
  }

  for (const item of activeItems) {
    if (item.status === 'completed' || item.status === 'cancelled') continue
    const categoryId = itemCatMap.get(item.menu_item_id)
    if (!categoryId) continue
    const stationId = catToStation.get(categoryId)
    if (!stationId) continue
    const counts = stationCounts.get(stationId)
    if (!counts) continue
    const qty = item.quantity || 1
    if (item.status === 'pending') counts.pending += qty
    else if (item.status === 'preparing') counts.preparing += qty
    else if (item.status === 'ready') counts.ready += qty
  }

  const stations = kdsStations.map(s => {
    const counts = stationCounts.get(s.id) || { pending: 0, preparing: 0, ready: 0 }
    return {
      id: s.id,
      name: s.name,
      ...counts,
      bottleneck: counts.pending >= 3,
    }
  })

  return NextResponse.json({ stations })
}
