'use client'

import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/lib/auth-context'

interface Order {
  id: number
  order_number: string
  verification_code: string
  status: 'pending' | 'preparing' | 'ready' | 'collected'
  created_at: string
  items?: any
  total_amount?: number
  order_type?: 'dine_in' | 'take_away'
  payment_status?: string
}

interface OrderItem {
  id: number
  order_id: number
  order_number: string
  verification_code: string
  menu_item_name: string
  price_per_item: number
  quantity: number
  total_price: number
}

export default function OrdersManagement({ isDarkTheme = true }: { isDarkTheme?: boolean }) {
  const { session: authSession } = useAuth()
  const [orders, setOrders] = useState<Order[]>([])
  const [orderItems, setOrderItems] = useState<{ [key: string]: OrderItem[] }>({})
  const [isLoading, setIsLoading] = useState(true)
  const [tables, setTables] = useState<{ num: number; occupied: boolean; order: { order_number: string; status?: string } | null }[]>([])
  
  // Theme colors
  const bgColor = isDarkTheme ? 'bg-gray-900' : 'bg-gray-50'
  const textPrimary = isDarkTheme ? 'text-white' : 'text-gray-900'
  const textSecondary = isDarkTheme ? 'text-gray-400' : 'text-gray-600'
  const cardBg = isDarkTheme ? 'bg-gray-800' : 'bg-white'
  const cardBorder = isDarkTheme ? 'border-gray-700' : 'border-gray-200'
  const cardShadow = isDarkTheme ? '' : 'shadow-md'
  const [updatingOrders, setUpdatingOrders] = useState<Set<string>>(new Set())
  // Mobile/tablet/laptop UX: tap a card to focus it in a centered modal
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null)
  
  // Bell sound for new orders
  const playBellSound = useCallback(() => {
    console.log('🔔 Attempting to play notification sound...')
    try {
      // Create Web Audio API beep sound (more reliable than MP3)
      const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)()
      const oscillator = audioContext.createOscillator()
      const gainNode = audioContext.createGain()
      
      oscillator.connect(gainNode)
      gainNode.connect(audioContext.destination)
      
      // Bell-like double beep
      oscillator.frequency.value = 800
      gainNode.gain.setValueAtTime(0.3, audioContext.currentTime)
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3)
      
      oscillator.start(audioContext.currentTime)
      oscillator.stop(audioContext.currentTime + 0.3)
      
      // Second beep
      setTimeout(() => {
        const oscillator2 = audioContext.createOscillator()
        const gainNode2 = audioContext.createGain()
        oscillator2.connect(gainNode2)
        gainNode2.connect(audioContext.destination)
        oscillator2.frequency.value = 1000
        gainNode2.gain.setValueAtTime(0.3, audioContext.currentTime)
        gainNode2.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3)
        oscillator2.start(audioContext.currentTime)
        oscillator2.stop(audioContext.currentTime + 0.3)
      }, 150)
      
      console.log('✅ Notification sound played successfully!')
    } catch (error) {
      console.error('❌ Could not play notification sound:', error)
    }
  }, [])

  const loadOrders = useCallback(async (opts?: { showLoading?: boolean }) => {
    const showLoading = opts?.showLoading ?? false

    if (showLoading) setIsLoading(true)

    if (!supabase) {
      console.error('❌ Supabase client is null/undefined!')
      setIsLoading(false)
      return
    }

    try {
      // SECURITY: Load via secured API (no direct DB reads from client)
      const session = authSession

      if (!session?.access_token) {
        alert('Session expired. Please login again.')
        window.location.href = '/login'
        return
      }

      const response = await fetch('/api/orders', {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${session.access_token}`
        }
      })

      const result = await response.json()

      if (!response.ok) {
        console.error('❌ Error loading orders via API:', result?.error)
        alert('Failed to load orders: ' + (result?.error || 'Unknown error'))
        return
      }

      const ordersData = (result?.orders as any[]) || []
      const itemsData = (result?.orderItems as any[]) || []

      setOrders(ordersData)

      // Group items by order_id
      const itemsGrouped = itemsData.reduce((acc: Record<string, OrderItem[]>, item: any) => {
        const orderId = item.order_id.toString()
        if (!acc[orderId]) acc[orderId] = []
        acc[orderId].push(item)
        return acc
      }, {} as { [key: string]: OrderItem[] })

      setOrderItems(itemsGrouped)
    } catch (error) {
      console.error('Error loading orders:', error)
    } finally {
      if (showLoading) setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    // Initial load
    loadOrders({ showLoading: true })

    // 🔥 REAL-TIME SUBSCRIPTIONS - Updates instantly when DB changes!
    console.log('📡 Setting up real-time subscriptions...')
    
    const channel = supabase
      .channel('dashboard-orders')
      .on('postgres_changes', 
        { event: 'INSERT', schema: 'public', table: 'orders' }, 
        async (payload) => {
          console.log('🔔 NEW ORDER DETECTED:', payload.new)
          // Play bell sound for new order
          playBellSound()
          // Reload orders to get the new one
          await loadOrders({ showLoading: false })
        }
      )
      .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders' },
        (payload) => {
          console.log('🔄 ORDER UPDATED:', payload.new)
          const updatedOrder = payload.new as any
          
          // Update order in state immediately
          // CRITICAL: Use order.id (unique) NOT order_number (can repeat daily!)
          setOrders(prevOrders => {
            // If status changed to completed, remove it by ID
            if (updatedOrder.status === 'completed') {
              return prevOrders.filter(o => o.id !== updatedOrder.id)
            }
            
            // Otherwise update the order in place using ID
            // This prevents updating the wrong order when order_numbers repeat
            return prevOrders.map(order => 
              order.id === updatedOrder.id 
                ? { ...order, ...updatedOrder }
                : order
            )
          })
          
          // No need to reload items - they don't change when status changes!
        }
      )
      .on('postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'orders' },
        (payload) => {
          console.log('🗑️ ORDER DELETED:', payload.old)
          const deletedOrder = payload.old as any
          
          // CRITICAL FIX: Remove order from state using unique ID
          setOrders(prevOrders => 
            prevOrders.filter(o => o.id !== deletedOrder.id)
          )
        }
      )
      .subscribe((status) => {
        console.log('📡 Realtime subscription status:', status)
      })

    return () => {
      console.log('🔌 Cleaning up real-time subscriptions...')
      channel.unsubscribe()
    }
  }, [loadOrders])

  const loadTables = useCallback(async () => {
    try {
      const res = await fetch('/api/tables')
      const data = await res.json()
      if (data.tables) setTables(data.tables)
    } catch (err) {
      console.error('Failed to load tables:', err)
    }
  }, [])

  useEffect(() => {
    loadTables()
  }, [loadTables])

  // FIX: Accept string or number to handle type inconsistency
  const updateOrderStatus = async (orderId: string | number, newStatus: string) => {
    const orderIdStr = orderId.toString()
    console.log('🔄 Updating order status...', { orderId: orderIdStr, newStatus })
    
    setUpdatingOrders(prev => {
      const newSet = new Set(prev)
      newSet.add(orderIdStr)
      return newSet
    })

    try {
      // If status is 'collected', directly update to 'completed'
      const finalStatus = newStatus === 'collected' ? 'completed' : newStatus
      
      console.log('🔄 Calling API to update order...', { orderId, finalStatus })
      
      // SECURITY: Call API route instead of direct DB access
      // Get user token for authentication
      const session = authSession
      
      if (!session?.access_token) {
        alert('Session expired. Please login again.')
        window.location.href = '/login'
        return
      }

      const response = await fetch('/api/orders', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({
          orderId: orderIdStr,
          status: finalStatus,
          paymentStatus: newStatus === 'collected' ? 'paid' : undefined
        })
      })

      const result = await response.json()

      if (!response.ok) {
        console.error('❌ Error updating order status:', result.error)
        alert('Failed to update order status: ' + result.error)
        return
      }

      console.log('✅ Order status updated successfully via API!')
      
          // If original status was 'collected', remove from UI immediately
      if (newStatus === 'collected') {
        // Remove from UI immediately
        // CRITICAL FIX: Filter by id, not order_number
        setOrders(prevOrders => prevOrders.filter(o => o.id.toString() !== orderIdStr))
        console.log(`✅ Order ID ${orderIdStr} marked as completed and removed`)
      } else {
        // For other statuses, realtime subscription will update UI automatically
        console.log(`✅ Order ID ${orderIdStr} status updated to ${finalStatus}`)
      }
    } catch (error) {
      console.error('Error updating order status:', error)
      alert('Failed to update order status')
    } finally {
      setUpdatingOrders(prev => {
        const newSet = new Set(prev)
        newSet.delete(orderIdStr)
        return newSet
      })
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200'
      case 'preparing':
        return 'bg-blue-100 text-blue-800 border-blue-200'
      case 'ready':
        return 'bg-green-100 text-green-800 border-green-200'
      case 'collected':
        return 'bg-gray-100 text-gray-800 border-gray-200'
      case 'completed':
        return 'bg-purple-100 text-purple-800 border-purple-200'
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200'
    }
  }

  const calculateTotal = (orderId: number): number => {
    const items = orderItems[orderId.toString()] || []
    return items.reduce((total, item) => {
      return total + item.total_price
    }, 0)
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <div className={`animate-spin rounded-full h-12 w-12 border-b-2 ${isDarkTheme ? 'border-yellow-400' : 'border-secondary'} mx-auto mb-4`}></div>
          <p className={textSecondary}>Loading orders...</p>
        </div>
      </div>
    )
  }

  if (orders.length === 0) {
    return (
      <div className="text-center py-12">
        <div className="text-6xl mb-4">📋</div>
        <h3 className={`text-lg font-medium ${textPrimary} mb-2`}>No active orders</h3>
        <p className={textSecondary}>New orders will appear here automatically</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Tables Overview */}
      <div className={`${cardBg} rounded-lg border ${cardBorder} p-5`}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className={`font-bold ${textPrimary}`}>Tables Overview</h3>
              <p className={`text-xs ${textSecondary}`}>
                {tables.filter(t => t.occupied).length} of 10 tables occupied
              </p>
          </div>
          <div className="flex gap-2 text-xs">
            <span className="flex items-center gap-1 text-green-500">● Free</span>
            <span className="flex items-center gap-1 text-orange-400">● Occupied</span>
          </div>
        </div>
        <div className="grid grid-cols-5 sm:grid-cols-5 gap-2">
          {tables.map((table) => (
            <div
              key={table.num}
              className={`relative rounded-lg border-2 p-3 text-center transition-all ${
                table.occupied
                  ? 'border-orange-400 bg-orange-500/10'
                  : 'border-green-500/40 bg-green-500/5'
              }`}
            >
              <p className={`text-lg font-black ${table.occupied ? 'text-orange-400' : 'text-green-500'}`}>
                T{table.num}
              </p>
              {table.occupied && table.order && (
                <p className="text-[10px] mt-1 font-semibold text-orange-300 truncate">
                  #{table.order.order_number}
                </p>
              )}
              {!table.occupied && (
                <p className="text-[10px] mt-1 text-green-500/60">Free</p>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="mb-8">
        <h2 className={`text-2xl font-semibold ${textPrimary}`}>Active Orders ({orders.length})</h2>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
        {orders.map((order, index) => {
          const items = orderItems[order.id.toString()] || []
          const total = calculateTotal(order.id)
          const isUpdating = updatingOrders.has(order.id.toString())
          
          return (
            <div
              key={`order-${index}-${order.id}-${order.order_number}`}
              className={`${cardBg} rounded-lg ${cardShadow} border ${cardBorder} hover:shadow-lg transition-all duration-200 cursor-pointer`}
              onClick={(e) => {
                // Don't open modal when interacting with controls
                const target = e.target as HTMLElement
                if (target.closest('button') || target.closest('select') || target.closest('option')) return
                setActiveOrderId(order.id.toString())
              }}
              role="button"
            >
              <div className="p-6">
                {/* Header with Order Number and Badges */}
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className={`text-lg font-semibold ${textPrimary}`}>
                      Order #{order.order_number}
                    </h3>
                    <div className="text-sm sm:text-base text-gray-200 font-semibold mt-1">
                      Verification: <span className="font-black text-white">{order.verification_code}</span>
                    </div>
                  </div>
                  {/* Order badges */}
                  <div className="flex flex-col gap-2 items-end">
                    {order.order_type && (
                      <span className="px-3 py-1 rounded-full text-xs sm:text-sm font-medium bg-teal-700 text-white border border-teal-600 whitespace-nowrap">
                        {order.order_type === 'dine_in' ? 'DINE IN' : 'TAKE AWAY'}
                      </span>
                    )}
                    <span className={`px-3 py-1 rounded-full text-xs sm:text-sm font-medium border ${getStatusColor(order.status)} whitespace-nowrap`}>
                      {order.status.toUpperCase()}
                    </span>
                  </div>
                </div>
                
                {/* Timestamp */}
                <div className="mb-4">
                  <p className={`text-xs ${textSecondary}`}>
                    {new Date(order.created_at).toLocaleString('en-IN', {
                      timeZone: 'Asia/Kolkata',
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                      hour12: true
                    })}
                  </p>
                </div>

              {/* Order Items */}
              <div className="mb-4">
                <h4 className={`font-medium ${textPrimary} mb-2`}>Items:</h4>
                <div className={`${isDarkTheme ? 'bg-gray-700' : 'bg-gray-50'} p-3 rounded-md`}>
                  <div className="space-y-1">
                    {items.map((item, index) => {
                      // Format: name price quantity total
                      const total = item.price_per_item * item.quantity
                      return (
                        <div key={item.id ?? `${order.id}-${index}`} className={`text-sm font-medium ${textPrimary} flex items-center justify-between`}>
                          <span className="flex-1">{item.menu_item_name}</span>
                          <span className="w-16 text-center">{item.price_per_item}</span>
                          <span className="w-12 text-center">{item.quantity}x</span>
                          <span className="w-16 text-center text-green-500">{total}</span>
                        </div>
                      )
                    })}
                  </div>
                </div>
                <div className={`flex justify-between items-center mt-3 pt-2 border-t ${cardBorder}`}>
                  <span className={`font-medium ${textPrimary}`}>Total:</span>
                  <span className="font-bold text-lg text-green-500">₹{total.toFixed(0)}</span>
                </div>
              </div>

                {/* Mark as Paid button */}
                <button
                  onClick={() => updateOrderStatus(order.id, 'collected')}
                  disabled={isUpdating}
                  className={`w-full px-4 py-3 rounded-lg text-sm font-bold transition-all duration-200 shadow-sm ${
                    isUpdating
                      ? 'bg-gray-400 text-white cursor-not-allowed'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white active:scale-[0.98]'
                  }`}
                >
                  {isUpdating ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2 inline-block"></div>
                      Processing...
                    </>
                  ) : (
                    'Mark as Paid'
                  )}
                </button>
              </div>
            </div>
          )
        })}
      </div>

      {/* Focused Order Modal (click/tap outside to close) */}
      {activeOrderId && (() => {
        const activeOrder = orders.find(o => o.id.toString() === activeOrderId)
        if (!activeOrder) return null

        const items = orderItems[activeOrder.id.toString()] || []
        const total = calculateTotal(activeOrder.id)
        const isUpdating = updatingOrders.has(activeOrder.id.toString())

        return (
          <div
            className="fixed left-0 right-0 bottom-[-10vh] top-[-10vh] w-screen z-[9999] flex items-center justify-center bg-black/60 p-4"
            onClick={() => setActiveOrderId(null)}
          >
            <div
              className={`w-full max-w-md ${cardBg} rounded-lg ${cardShadow} border ${cardBorder}`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-6">
                {/* Header with Order Number and Status Badge */}
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className={`text-lg font-semibold ${textPrimary}`}>
                      Order #{activeOrder.order_number}
                    </h3>
                    <div className="text-sm sm:text-base text-gray-200 font-semibold mt-1">
                      Verification: <span className="font-black text-white">{activeOrder.verification_code}</span>
                    </div>
                  </div>
                  {/* Order badges */}
                  <div className="flex flex-col gap-2 items-end">
                    {activeOrder.order_type && (
                      <span className="px-3 py-1 rounded-full text-xs sm:text-sm font-medium bg-teal-700 text-white border border-teal-600 whitespace-nowrap">
                        {activeOrder.order_type === 'dine_in' ? 'DINE IN' : 'TAKE AWAY'}
                      </span>
                    )}
                    <span className={`px-3 py-1 rounded-full text-xs sm:text-sm font-medium border ${getStatusColor(activeOrder.status)} whitespace-nowrap`}>
                      {activeOrder.status.toUpperCase()}
                    </span>
                  </div>
                </div>

                {/* Timestamp */}
                <div className="mb-4">
                  <p className={`text-xs ${textSecondary}`}>
                    {new Date(activeOrder.created_at).toLocaleString('en-IN', {
                      timeZone: 'Asia/Kolkata',
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                      hour12: true
                    })}
                  </p>
                </div>

                {/* Order Items */}
                <div className="mb-4">
                  <h4 className={`font-medium ${textPrimary} mb-2`}>Items:</h4>
                  <div className={`${isDarkTheme ? 'bg-gray-700' : 'bg-gray-50'} p-3 rounded-md`}>
                    <div className="space-y-1">
                      {items.map((item, index) => {
                        const lineTotal = item.price_per_item * item.quantity
                        return (
                          <div key={item.id ?? `${activeOrder.id}-${index}`} className={`text-sm font-medium ${textPrimary} flex items-center justify-between`}>
                            <span className="flex-1">{item.menu_item_name}</span>
                            <span className="w-16 text-center">{item.price_per_item}</span>
                            <span className="w-12 text-center">{item.quantity}x</span>
                            <span className="w-16 text-center text-green-500">{lineTotal}</span>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                  <div className={`flex justify-between items-center mt-3 pt-2 border-t ${cardBorder}`}>
                    <span className={`font-medium ${textPrimary}`}>Total:</span>
                    <span className="font-bold text-lg text-green-500">₹{total.toFixed(0)}</span>
                  </div>
                </div>

                {/* Mark as Paid button */}
                <button
                  onClick={() => updateOrderStatus(activeOrder.id, 'collected')}
                  disabled={isUpdating}
                  className={`w-full px-4 py-3 rounded-lg text-sm font-bold transition-all duration-200 shadow-sm ${
                    isUpdating
                      ? 'bg-gray-400 text-white cursor-not-allowed'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white active:scale-[0.98]'
                  }`}
                >
                  {isUpdating ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2 inline-block"></div>
                      Processing...
                    </>
                  ) : (
                    'Mark as Paid'
                  )}
                </button>
              </div>
            </div>
          </div>
        )
      })()}
    </div>
  )
}