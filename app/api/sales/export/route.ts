import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { validateAdminAuth } from '@/lib/api-auth'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

// SECURITY: Only owner and sales roles can export data
export async function POST(req: NextRequest) {
  try {
    // SECURITY: Validate authentication and authorization
    const { user, role, error: authError } = await validateAdminAuth(req)
    
    if (authError || !user) {
      console.warn('[/api/sales/export] Unauthorized access attempt')
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }
    
    // SECURITY FIX: Reduced verbose logging in production
    if (process.env.NODE_ENV === 'development') {
      console.log(`[/api/sales/export] Authenticated user: ${user.email} (${role})`)
    }
    
    const { startDate, endDate } = await req.json()

    if (!startDate || !endDate) {
      return NextResponse.json({ error: 'Start and end dates are required' }, { status: 400 })
    }

    if (!supabaseServiceKey) {
      console.error('[/api/sales/export] CRITICAL: SUPABASE_SERVICE_ROLE_KEY is not configured')
      return NextResponse.json({ error: 'Server configuration error' }, { status: 500 })
    }

    // Create Supabase client with service role
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // Fetch orders with items for the date range
    const { data: orders, error: ordersError } = await supabase
      .from('orders')
      .select('*')
      .eq('status', 'completed')
      .gte('created_at', `${startDate}T00:00:00`)
      .lte('created_at', `${endDate}T23:59:59`)
      .order('created_at', { ascending: true })

    if (ordersError) {
      console.error('Error fetching orders:', ordersError)
      return NextResponse.json({ error: 'Failed to fetch orders' }, { status: 500 })
    }

    // Fetch order items for all orders
    // IMPORTANT: Join by unique order_id (not order_number, which can repeat across days)
    const orderIds = orders?.map(o => o.id) || []
    const { data: orderItems, error: itemsError } = await supabase
      .from('order_items')
      .select('*')
      .in('order_id', orderIds)

    if (itemsError) {
      console.error('Error fetching order items:', itemsError)
      return NextResponse.json({ error: 'Failed to fetch order items' }, { status: 500 })
    }

    // Group items by order_id
    const itemsByOrderId: { [key: number]: any[] } = {}
    orderItems?.forEach((item: any) => {
      if (!itemsByOrderId[item.order_id]) {
        itemsByOrderId[item.order_id] = []
      }
      itemsByOrderId[item.order_id].push(item)
    })

    // SECURITY: Sanitize data to prevent CSV formula injection
    const sanitizeCSV = (value: string): string => {
      if (!value) return ''
      const str = String(value)
      // Remove leading characters that could trigger formulas: = + - @
      if (/^[=+\-@]/.test(str)) {
        return "'" + str // Prefix with single quote to treat as text
      }
      return str
    }

    // Generate CSV
    let csv = '=== SALES REPORT ===\n'
    csv += `Date Range,${startDate} to ${endDate}\n`
    csv += `Total Orders,${orders?.length || 0}\n`
    csv += `Total Revenue,₹${orders?.reduce((sum, o) => sum + parseFloat(o.total_amount || 0), 0).toFixed(2)}\n\n`

    csv += '=== DETAILED ORDERS ===\n'
    csv += 'Order #,Date,Time,Customer,Item Name,Variant,Quantity,Unit Price,Line Total,Order Total\n'

    orders?.forEach(order => {
      const orderDate = new Date(order.created_at)
      const date = orderDate.toLocaleDateString('en-IN')
      const time = orderDate.toLocaleTimeString('en-IN', { 
        hour: '2-digit', 
        minute: '2-digit',
        hour12: true 
      })
      
      // SECURITY: Sanitize customer name to prevent formula injection
      const safeCustomerName = sanitizeCSV(order.customer_name || 'Customer')
      
      const items = itemsByOrderId[order.id] || []
      
      if (items.length > 0) {
        items.forEach((item: any, index: number) => {
          // SECURITY: Sanitize all user-provided fields
          const safeItemName = sanitizeCSV(item.menu_item_name || 'N/A')
          const safeVariant = sanitizeCSV(item.variant || 'Standard')
          
          csv += `#${order.order_number},${date},${time},"${safeCustomerName}","${safeItemName}","${safeVariant}",${item.quantity},₹${item.price_per_item},₹${item.total_price},${index === 0 ? '₹' + order.total_amount : ''}\n`
        })
      } else {
        csv += `#${order.order_number},${date},${time},"${safeCustomerName}","No items","N/A",0,₹0,₹0,₹${order.total_amount}\n`
      }
    })

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename="sales-export-${startDate}-to-${endDate}.csv"`
      }
    })

  } catch (error) {
    console.error('Export error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
