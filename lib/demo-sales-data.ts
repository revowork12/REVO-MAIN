/**
 * Demo sales data generator — return realistic RESTAURANT sales analytics.
 * Delete this file to instantly revert to live Supabase data.
 */

const MENU_ITEMS = [
  { name: 'Filter Coffee', price: 30 },
  { name: 'Masala Dosa', price: 90 },
  { name: 'Idli (2 pcs)', price: 50 },
  { name: 'Vada (2 pcs)', price: 40 },
  { name: 'Upma', price: 45 },
  { name: 'Pongal', price: 55 },
  { name: 'Chapati + Kurma', price: 70 },
  { name: 'Parotta + Salna', price: 80 },
  { name: 'Veg Biryani', price: 120 },
  { name: 'Gobi Manchurian', price: 100 },
  { name: 'Mushroom Pepper Fry', price: 110 },
  { name: 'Chicken 65', price: 150 },
  { name: 'Egg Curry', price: 90 },
  { name: 'Fish Fry', price: 140 },
  { name: 'Lemon Tea', price: 20 },
  { name: 'Ginger Tea', price: 15 },
  { name: 'Cold Coffee', price: 60 },
  { name: 'Fresh Lime Soda', price: 35 },
  { name: 'Butter Milk', price: 20 },
  { name: 'Lassi', price: 50 },
  { name: 'Fruit Salad', price: 70 },
  { name: 'Ice Cream', price: 40 },
]

const ORDER_TYPES: ('dine_in' | 'take_away')[] = ['dine_in', 'take_away']

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

function pickItems(): { name: string; price: number; qty: number }[] {
  const count = randInt(1, 5)
  const selected = new Set<number>()
  const items: { name: string; price: number; qty: number }[] = []
  for (let i = 0; i < count; i++) {
    let idx = randInt(0, MENU_ITEMS.length - 1)
    if (selected.has(idx)) continue
    selected.add(idx)
    const item = MENU_ITEMS[idx]
    items.push({ name: item.name, price: item.price, qty: randInt(1, 3) })
  }
  return items.length > 0 ? items : [{ name: 'Filter Coffee', price: 30, qty: 1 }]
}

function makeISTString(hour: number, minute: number): string {
  const now = new Date()
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), hour - 5, minute - 30))
  return d.toISOString()
}

export function generateDemoSalesData() {
  const ordersByHour: Record<number, number> = {}
  const allCompletedOrders: any[] = []

  // Generate 40‑60 orders spread across 10AM → 10PM
  const totalOrders = randInt(40, 60)
  let orderIdCounter = 1000

  for (let i = 0; i < totalOrders; i++) {
    const hour = randInt(10, 21)
    const minute = randInt(0, 3) * 15
    const items = pickItems()
    const total = items.reduce((s, it) => s + it.price * it.qty, 0)

    ordersByHour[hour] = (ordersByHour[hour] || 0) + 1
    orderIdCounter++

    allCompletedOrders.push({
      order_number: orderIdCounter,
      verification_number: `VER${String(orderIdCounter).padStart(5, '0')}`,
      total_amount: total,
      status: 'completed',
      created_at: makeISTString(hour, minute),
      order_type: pick(ORDER_TYPES),
      items: items.map((it, idx) => ({
        order_id: orderIdCounter,
        menu_item_name: it.name,
        quantity: it.qty,
        price_per_item: it.price,
        total_price: it.price * it.qty,
      })),
    })
  }

  // Sort by created_at descending (most recent first) — matches API
  allCompletedOrders.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

  // Prepare item order counts
  const itemCountMap: Record<string, number> = {}
  for (const order of allCompletedOrders) {
    for (const item of order.items) {
      itemCountMap[item.menu_item_name] = (itemCountMap[item.menu_item_name] || 0) + item.quantity
    }
  }
  const itemOrderCounts = Object.entries(itemCountMap)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)

  // Most sold item
  const top = itemOrderCounts[0]
  const mostSoldItem = top ? `${top.name} (${top.count} sold)` : 'No orders yet'

  // Totals
  const todayTotalRevenue = allCompletedOrders.reduce((s, o) => s + o.total_amount, 0)
  const todayOrderCount = allCompletedOrders.length
  const totalItemsSold = itemOrderCounts.reduce((s, it) => s + it.count, 0)

  // Peak time
  let peakHour = 0
  let maxOrders = 0
  for (const [hourStr, count] of Object.entries(ordersByHour)) {
    const h = parseInt(hourStr)
    if (count > maxOrders) { maxOrders = count; peakHour = h }
  }
  const fmt12 = (h: number) => `${h % 12 || 12}:00 ${h >= 12 ? 'PM' : 'AM'}`
  const peakTime = peakHour > 0 ? `${fmt12(peakHour)} — ${fmt12(peakHour + 1)}` : 'No orders yet'

  const hoursActive = Math.max(1, Math.min(22, new Date().getHours() + 1) - 10)
  const avgOrdersPerHour = (todayOrderCount / hoursActive).toFixed(1)
  const avgRevenuePerHour = (todayTotalRevenue / hoursActive).toFixed(0)

  return {
    todayTotalRevenue,
    todayOrderCount,
    totalItemsSold,
    peakTime,
    mostSoldItem,
    avgOrdersPerHour,
    avgRevenuePerHour,
    itemOrderCounts,
    ordersByHour,
    allCompletedOrders,
  }
}
