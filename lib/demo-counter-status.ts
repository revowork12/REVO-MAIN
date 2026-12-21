function ago(minutes: number): string {
  return new Date(Date.now() - minutes * 60 * 1000).toISOString()
}

function timeStr(minutes: number): string {
  return new Date(Date.now() - minutes * 60 * 1000).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  })
}

interface CounterStatusEntry {
  id: number
  order_id: number
  category_id: number
  category_name: string
  status: string
  created_at: string
  updated_at: string
}

interface DemoOrderItem {
  name: string
  qty: number
  price: number
  total: number
}

interface StationData {
  station_id: string
  station_name: string
  category_name: string
  category_id: string
  status: string
  timestamp: string
  progress: number
  preparing_orders: number[]
  ready_orders: number[]
}

interface TrackResponse {
  order_id: number
  order_number: number
  verification_code: string
  restaurant_name: string
  restaurant_timing: string
  date: string
  time: string
  items: DemoOrderItem[]
  grand_total: number
  stations: StationData[]
  all_ready: boolean
  session_id: string
}

const DEMO_ORDER_META: Record<number, { orderNumber: number; verificationCode: string; createdAt: number; restaurantName: string; items: DemoOrderItem[] }> = {
  1: {
    orderNumber: 101,
    verificationCode: 'DEMO001',
    createdAt: 5,
    restaurantName: 'RESTAURANT',
    items: [
      { name: 'Masala Dosa', qty: 2, price: 120, total: 240 },
      { name: 'Plain Dosa', qty: 1, price: 100, total: 100 },
      { name: 'Dal Makhani', qty: 1, price: 180, total: 180 },
    ],
  },
  2: {
    orderNumber: 102,
    verificationCode: 'DEMO002',
    createdAt: 12,
    restaurantName: 'RESTAURANT',
    items: [
      { name: 'Ghee Podi Masala Dosa', qty: 1, price: 150, total: 150 },
      { name: 'Rava Dosa', qty: 1, price: 130, total: 130 },
    ],
  },
  3: {
    orderNumber: 103,
    verificationCode: 'DEMO003',
    createdAt: 2,
    restaurantName: 'RESTAURANT',
    items: [
      { name: 'Ghee Dosa', qty: 3, price: 140, total: 420 },
      { name: 'Fresh Lime Soda', qty: 1, price: 60, total: 60 },
    ],
  },
  4: {
    orderNumber: 104,
    verificationCode: 'DEMO004',
    createdAt: 1,
    restaurantName: 'RESTAURANT',
    items: [
      { name: 'Paper Dosa', qty: 1, price: 110, total: 110 },
      { name: 'Set Dosa', qty: 2, price: 120, total: 240 },
    ],
  },
  5: {
    orderNumber: 105,
    verificationCode: 'DEMO005',
    createdAt: 25,
    restaurantName: 'RESTAURANT',
    items: [
      { name: 'Onion Dosa', qty: 1, price: 120, total: 120 },
    ],
  },
  6: {
    orderNumber: 106,
    verificationCode: 'DEMO006',
    createdAt: 8,
    restaurantName: 'RESTAURANT',
    items: [
      { name: 'Fresh Lime Soda', qty: 2, price: 60, total: 120 },
      { name: 'Watermelon Juice', qty: 1, price: 80, total: 80 },
      { name: 'Gulab Jamun', qty: 2, price: 50, total: 100 },
    ],
  },
  7: {
    orderNumber: 107,
    verificationCode: 'DEMO007',
    createdAt: 3,
    restaurantName: 'RESTAURANT',
    items: [
      { name: 'Mushroom Pepper Fry', qty: 1, price: 200, total: 200 },
      { name: 'Paneer Tikka', qty: 1, price: 220, total: 220 },
      { name: 'Butter Chicken', qty: 1, price: 280, total: 280 },
    ],
  },
  8: {
    orderNumber: 108,
    verificationCode: 'DEMO008',
    createdAt: 20,
    restaurantName: 'RESTAURANT',
    items: [
      { name: 'Ice Cream', qty: 2, price: 70, total: 140 },
    ],
  },
}

const ORDER_ID_BY_NUMBER: Record<string, number> = {}
for (const [id, meta] of Object.entries(DEMO_ORDER_META)) {
  ORDER_ID_BY_NUMBER[String(meta.orderNumber)] = Number(id)
}

function buildStationData(
  catId: number,
  catName: string,
  status: string,
  timestampMinutes: number,
  orderNumber: number,
): StationData {
  const effectiveStatus = status.toUpperCase()
  const progress = effectiveStatus === 'READY' || effectiveStatus === 'COMPLETED' ? 100 : effectiveStatus === 'PREPARING' ? 50 : 10
  const isReady = effectiveStatus === 'READY'

  return {
    station_id: `cat_${catId}`,
    station_name: catName,
    category_name: catName,
    category_id: String(catId),
    status: effectiveStatus,
    timestamp: timeStr(timestampMinutes),
    progress,
    preparing_orders: isReady ? [] : [orderNumber],
    ready_orders: isReady ? [orderNumber] : [],
  }
}

function buildDemoOrderForTrack(dbOrderId: number): TrackResponse | null {
  const meta = DEMO_ORDER_META[dbOrderId]
  if (!meta) return null

  const orderId = dbOrderId
  const allReady = dbOrderId === 5 || dbOrderId === 8

  const stations: StationData[] = []

  if (dbOrderId === 1) {
    stations.push(buildStationData(1, 'Dosa', 'preparing', 5, 101))
    stations.push(buildStationData(4, 'Curry', 'pending', 5, 101))
  } else if (dbOrderId === 2) {
    stations.push(buildStationData(1, 'Dosa', 'preparing', 12, 102))
  } else if (dbOrderId === 3) {
    stations.push(buildStationData(1, 'Dosa', 'pending', 2, 103))
    stations.push(buildStationData(2, 'Juice', 'pending', 2, 103))
  } else if (dbOrderId === 4) {
    stations.push(buildStationData(1, 'Dosa', 'pending', 1, 104))
  } else if (dbOrderId === 5) {
    stations.push(buildStationData(1, 'Dosa', 'ready', 25, 105))
  } else if (dbOrderId === 6) {
    stations.push(buildStationData(2, 'Juice', 'preparing', 8, 106))
    stations.push(buildStationData(5, 'Dessert', 'pending', 8, 106))
  } else if (dbOrderId === 7) {
    stations.push(buildStationData(3, 'Grill', 'preparing', 3, 107))
    stations.push(buildStationData(4, 'Curry', 'pending', 3, 107))
  } else if (dbOrderId === 8) {
    stations.push(buildStationData(5, 'Dessert', 'ready', 20, 108))
  }

  return {
    order_id: orderId,
    order_number: meta.orderNumber,
    verification_code: meta.verificationCode,
    restaurant_name: meta.restaurantName,
    restaurant_timing: 'WED - MON, 5pm Onwards',
    date: new Date(Date.now() - meta.createdAt * 60 * 1000).toLocaleDateString('en-IN'),
    time: new Date(Date.now() - meta.createdAt * 60 * 1000).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }),
    items: meta.items,
    grand_total: meta.items.reduce((sum, i) => sum + i.total, 0),
    stations,
    all_ready: allReady,
    session_id: `sess_${orderId}`,
  }
}

export function getDemoTrackResponse(orderNumber: string, verificationCode: string): TrackResponse | null {
  const dbOrderId = ORDER_ID_BY_NUMBER[orderNumber]
  if (!dbOrderId) return null

  const meta = DEMO_ORDER_META[dbOrderId]
  if (meta.verificationCode !== verificationCode) return null

  return buildDemoOrderForTrack(dbOrderId)
}

/**
 * Counter status entries for all KDS demo orders.
 * Keyed by the KDS order id (e.g. "kds-dosa-1").
 */
const COUNTER_STATUS_BY_KDS_ORDER: Record<string, CounterStatusEntry[]> = {
  'kds-dosa-1': [
    { id: 1, order_id: 1, category_id: 1, category_name: 'Dosa', status: 'preparing', created_at: ago(5), updated_at: ago(3) },
    { id: 2, order_id: 1, category_id: 4, category_name: 'Curry', status: 'pending', created_at: ago(5), updated_at: ago(5) },
  ],
  'kds-dosa-2': [
    { id: 3, order_id: 2, category_id: 1, category_name: 'Dosa', status: 'preparing', created_at: ago(12), updated_at: ago(6) },
  ],
  'kds-dosa-3': [
    { id: 4, order_id: 3, category_id: 1, category_name: 'Dosa', status: 'pending', created_at: ago(2), updated_at: ago(2) },
    { id: 5, order_id: 3, category_id: 2, category_name: 'Juice', status: 'pending', created_at: ago(2), updated_at: ago(2) },
  ],
  'kds-dosa-4': [
    { id: 6, order_id: 4, category_id: 1, category_name: 'Dosa', status: 'pending', created_at: ago(1), updated_at: ago(1) },
  ],
  'kds-dosa-5': [
    { id: 7, order_id: 5, category_id: 1, category_name: 'Dosa', status: 'ready', created_at: ago(25), updated_at: ago(5) },
  ],
  'kds-juice-1': [
    { id: 8, order_id: 6, category_id: 2, category_name: 'Juice', status: 'preparing', created_at: ago(8), updated_at: ago(4) },
    { id: 9, order_id: 6, category_id: 5, category_name: 'Dessert', status: 'pending', created_at: ago(8), updated_at: ago(8) },
  ],
  'kds-grill-1': [
    { id: 10, order_id: 7, category_id: 3, category_name: 'Grill', status: 'preparing', created_at: ago(3), updated_at: ago(1) },
    { id: 11, order_id: 7, category_id: 4, category_name: 'Curry', status: 'pending', created_at: ago(3), updated_at: ago(3) },
  ],
  'kds-dessert-1': [
    { id: 12, order_id: 8, category_id: 5, category_name: 'Dessert', status: 'ready', created_at: ago(20), updated_at: ago(3) },
  ],
}

export function getDemoCounterStatusesForKDSOrder(kdsOrderId: string): CounterStatusEntry[] {
  return COUNTER_STATUS_BY_KDS_ORDER[kdsOrderId] || []
}

/* ─── Dashboard orders demo data ─── */

interface DashboardOrder {
  id: number
  order_number: string
  verification_code: string
  status: string
  created_at: string
  total_amount: number
  order_type: string
  payment_status: string
}

interface DashboardOrderItem {
  id: number
  order_id: number
  order_number: string
  verification_code: string
  menu_item_name: string
  price_per_item: number
  quantity: number
  total_price: number
}

const ORDER_OVERALL_STATUS: Record<number, string> = {
  1: 'preparing',
  2: 'preparing',
  3: 'pending',
  4: 'pending',
  5: 'ready',
  6: 'preparing',
  7: 'preparing',
  8: 'ready',
}

const ORDER_TYPES: Record<number, string> = {
  1: 'dine_in', 2: 'take_away', 3: 'dine_in', 4: 'dine_in',
  5: 'take_away', 6: 'dine_in', 7: 'dine_in', 8: 'dine_in',
}

let dashboardOrderItemIdCounter = 100

export function getDemoOrdersForDashboard(): { orders: DashboardOrder[]; orderItems: DashboardOrderItem[] } {
  const orders: DashboardOrder[] = []
  const orderItems: DashboardOrderItem[] = []

  for (const [dbOrderIdStr, meta] of Object.entries(DEMO_ORDER_META)) {
    const dbOrderId = Number(dbOrderIdStr)

    orders.push({
      id: dbOrderId,
      order_number: String(meta.orderNumber),
      verification_code: meta.verificationCode,
      status: ORDER_OVERALL_STATUS[dbOrderId] || 'pending',
      created_at: ago(meta.createdAt),
      total_amount: meta.items.reduce((s, i) => s + i.total, 0),
      order_type: ORDER_TYPES[dbOrderId] || 'dine_in',
      payment_status: dbOrderId === 5 || dbOrderId === 8 ? 'paid' : 'pending',
    })

    for (const item of meta.items) {
      dashboardOrderItemIdCounter++
      orderItems.push({
        id: dashboardOrderItemIdCounter,
        order_id: dbOrderId,
        order_number: String(meta.orderNumber),
        verification_code: meta.verificationCode,
        menu_item_name: item.name,
        price_per_item: item.price,
        quantity: item.qty,
        total_price: item.total,
      })
    }
  }

  return { orders, orderItems }
}
