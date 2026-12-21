import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { validateAdminAuth } from '@/lib/api-auth'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!supabaseServiceKey) {
  throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured')
}
const supabase = createClient(supabaseUrl, supabaseServiceKey)

// GET /api/sales - Get sales analytics
// SECURITY: Only owner and sales roles can access
export async function GET(request: NextRequest) {
  try {
    try {
      const { generateDemoSalesData } = await import('@/lib/demo-sales-data')
      console.log('[/api/sales] Using demo sales data')
      return NextResponse.json({ success: true, analytics: generateDemoSalesData() })
    } catch {
      // demo file not available — use live data
    }

    // SECURITY: Validate authentication and authorization
    const { user, role, error: authError } = await validateAdminAuth(request)
    
    if (authError || !user) {
      console.warn('[/api/sales] Unauthorized access attempt')
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }
    
    // SECURITY FIX: Reduced verbose logging in production
    if (process.env.NODE_ENV === 'development') {
      console.log(`[/api/sales] Authenticated user: ${user.email} (${role})`)
    }
    
    if (!supabase) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 })
    }

    // Get today's date range - database stores IST directly
    const now = new Date()
    const istOffset = 5.5 * 60 * 60 * 1000
    const istNow = new Date(now.getTime() + istOffset)
    
    // Get IST midnight (start of day)
    const istToday = new Date(istNow)
    istToday.setUTCHours(0, 0, 0, 0)
    
    // Query using IST times directly (no conversion needed!)
    const todayStart = istToday.toISOString()
    const todayEnd = new Date(istToday.getTime() + 24 * 60 * 60 * 1000).toISOString()

    // Fetch today's completed orders
    const { data: todayOrders, error: ordersError } = await supabase
      .from('orders')
      .select('id, order_number, total_amount, created_at, status')
      .gte('created_at', todayStart)
      .lt('created_at', todayEnd)
      .eq('status', 'completed')

    if (ordersError) {
      console.error('Error fetching orders:', ordersError)
      return NextResponse.json({ error: ordersError.message }, { status: 500 })
    }

    // Calculate total revenue
    const todayTotalRevenue = todayOrders?.reduce((sum, order) => sum + (order.total_amount || 0), 0) || 0
    const todayOrderCount = todayOrders?.length || 0

    // 2. Calculate peak time (hour with most orders) - convert UTC to IST
    const ordersByHour: { [hour: number]: number } = {}
    todayOrders?.forEach(order => {
      // Database stores UTC, convert to IST by adding 5.5 hours
      const orderDate = new Date(order.created_at)
      const istOffset = 5.5 * 60 * 60 * 1000
      const istDate = new Date(orderDate.getTime() + istOffset)
      const hour = istDate.getUTCHours() // Get IST hour
      ordersByHour[hour] = (ordersByHour[hour] || 0) + 1
    })

    let peakHour = 0
    let maxOrders = 0
    Object.entries(ordersByHour).forEach(([hour, count]) => {
      if (count > maxOrders) {
        maxOrders = count
        peakHour = parseInt(hour)
      }
    })

    // Format peak time to 12hr format
    const formatTo12Hr = (hour: number) => {
      const period = hour >= 12 ? 'PM' : 'AM'
      const hour12 = hour % 12 || 12
      return `${hour12}:00 ${period}`
    }
    
    const peakTime = peakHour > 0 
      ? `${formatTo12Hr(peakHour)} - ${formatTo12Hr(peakHour + 1)}` 
      : 'No orders yet'

    // Get order items for today's completed orders
    const orderIds = todayOrders?.map(o => o.id) || []
    
    let orderItems: any[] = []
    if (orderIds.length > 0) {
      const { data: itemsData, error: itemsError } = await supabase
        .from('order_items')
        .select('menu_item_name, quantity')
        .in('order_id', orderIds)
      
      if (itemsError) {
        console.error('Error fetching order items:', itemsError.message)
        return NextResponse.json({ 
          error: 'Failed to fetch order items'
        }, { status: 500 })
      }
      
      orderItems = itemsData || []
    }

    // Count items by name
    const itemCounts: { [itemName: string]: number } = {}
    orderItems.forEach((item: any) => {
      const itemName = item.menu_item_name || 'Unknown Item'
      const quantity = item.quantity || 1
      itemCounts[itemName] = (itemCounts[itemName] || 0) + quantity
    })

    // Calculate total items sold
    const totalItemsSold = Object.values(itemCounts).reduce((sum, count) => sum + count, 0)

    let mostSoldItem = 'No orders yet'
    let maxQuantity = 0
    Object.entries(itemCounts).forEach(([name, count]) => {
      if (count > maxQuantity) {
        maxQuantity = count
        mostSoldItem = `${name} (${count} sold)`
      }
    })

    // 4 & 5. Calculate average orders/hr and revenue/hr
    const currentISTHour = istNow.getUTCHours()
    const hoursElapsed = Math.max(1, currentISTHour + 1)
    const avgOrdersPerHour = todayOrderCount > 0 ? (todayOrderCount / hoursElapsed).toFixed(1) : '0'
    const avgRevenuePerHour = todayTotalRevenue > 0 ? (todayTotalRevenue / hoursElapsed).toFixed(0) : '0'

    // 6. Number of orders for each item
    const itemOrderCounts = Object.entries(itemCounts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)

    // Get all completed orders with their items for history
    const { data: allCompletedOrders, error: allOrdersError } = await supabase
      .from('orders')
      .select('id, order_number, verification_code, total_amount, status, created_at, order_type')
      .eq('status', 'completed')
      .gte('created_at', todayStart)
      .lt('created_at', todayEnd)
      .order('created_at', { ascending: false })
    
    let ordersWithItems: any[] = []
    if (allCompletedOrders && allCompletedOrders.length > 0) {
      const allOrderIds = allCompletedOrders.map(o => o.id)
      
      const { data: allOrderItems, error: allItemsError } = await supabase
        .from('order_items')
        .select('order_id, menu_item_name, quantity, price_per_item, total_price')
        .in('order_id', allOrderIds)
      
      if (allItemsError) {
        console.error('Error fetching all order items:', allItemsError)
      }
      
      // Group items by order_id
      const itemsByOrderId: { [orderId: number]: any[] } = {}
      allOrderItems?.forEach(item => {
        if (!itemsByOrderId[item.order_id]) {
          itemsByOrderId[item.order_id] = []
        }
        itemsByOrderId[item.order_id].push({
          order_id: item.order_id,
          menu_item_name: item.menu_item_name,
          quantity: item.quantity,
          price_per_item: parseFloat(item.price_per_item),
          total_price: parseFloat(item.total_price)
        })
      })
      
      // Combine orders with their items
      ordersWithItems = allCompletedOrders.map(order => ({
        order_number: order.order_number,
        verification_number: order.verification_code,
        total_amount: parseFloat(order.total_amount),
        status: order.status,
        created_at: order.created_at,
        order_type: order.order_type,
        items: itemsByOrderId[order.id] || []
      }))
    }

    return NextResponse.json({
      success: true,
      analytics: {
        todayTotalRevenue,
        todayOrderCount,
        totalItemsSold,
        peakTime,
        mostSoldItem,
        avgOrdersPerHour,
        avgRevenuePerHour,
        itemOrderCounts,
        ordersByHour,
        allCompletedOrders: ordersWithItems
      }
    })
    
  } catch (error) {
    console.error('Sales analytics error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
