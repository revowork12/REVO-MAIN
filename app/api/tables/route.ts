import { NextResponse } from 'next/server'

export async function GET() {
  try {
    const { getDemoTables } = await import('@/lib/demo-tables-data')
    const data = getDemoTables()
    if (data && data.length > 0) {
      return NextResponse.json({ tables: data })
    }
  } catch {}

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  const { createClient } = await import('@supabase/supabase-js')
  const supabase = createClient(supabaseUrl, supabaseAnonKey)

  const { data: dineInOrders } = await supabase
    .from('orders')
    .select('id, order_number, status')
    .eq('order_type', 'dine_in')
    .in('status', ['pending', 'preparing', 'ready'])

  const activeOrders = (dineInOrders || []) as { id: number; order_number: string; status: string }[]

  const tables = Array.from({ length: 10 }, (_, i) => {
    const num = i + 1
    const order = activeOrders[i]
    return {
      num,
      occupied: !!order,
      order: order ? { order_number: order.order_number, status: order.status } : null,
    }
  })

  return NextResponse.json({ tables })
}
