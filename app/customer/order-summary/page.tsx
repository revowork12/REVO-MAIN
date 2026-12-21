'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

interface OrderItem {
  id: number
  menu_item_id?: number
  name: string
  price: number
  quantity: number
}

export default function OrderSummaryPage() {
  const router = useRouter()
  const [orderItems, setOrderItems] = useState<OrderItem[]>([])
  const [isPlacingOrder, setIsPlacingOrder] = useState(false)
  const [selectedOrderType, setSelectedOrderType] = useState<'dine_in' | 'take_away' | null>(null)
  const [total, setTotal] = useState(0)

  useEffect(() => {
    // Get order data from sessionStorage
    const orderDataStr = sessionStorage.getItem('orderSummary')
    if (orderDataStr) {
      try {
        const orderData = JSON.parse(orderDataStr)
        setOrderItems(orderData.items)
        setTotal(orderData.total)
      } catch (error) {
        console.error('Error parsing order data:', error)
        // Redirect back to menu if invalid data
        router.push('/customer/menu')
      }
    } else {
      // No order data found, redirect to menu
      router.push('/customer/menu')
    }
  }, [])

  const handleSelectOrderType = async (orderType: 'dine_in' | 'take_away') => {
    if (orderItems.length === 0) return

    // Mark button as selected/processing
    setSelectedOrderType(orderType)

    try {
      // Save order type and data to sessionStorage for order-number page
      const orderDataForPlacement = {
        items: orderItems,
        total: total,
        orderType: orderType
      }
      
      sessionStorage.setItem('pendingOrder', JSON.stringify(orderDataForPlacement))
      
      // Navigate to order-number page (order will be placed when Track Order is clicked)
      router.push('/customer/order-number')
    } catch (error) {
      console.error('Error saving order data:', error)
      alert('Failed to proceed with order. Please try again.')
      setSelectedOrderType(null)
    }
  }

  const handlePlaceOrder_OLD = async (orderType: 'dine_in' | 'take_away') => {
    if (orderItems.length === 0) return

    setIsPlacingOrder(true)
    
    try {
      console.log('🔥 Creating order...')
      
      // Capture the exact IST timestamp when order is placed
      const orderPlacedTimestamp = new Date().toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      })
      
      // Store in sessionStorage for the tracking page to use
      sessionStorage.setItem('orderPlacedTimestamp', orderPlacedTimestamp)
      
      // Anonymous ordering - no customer info required
      const customerName = 'Anonymous'
      const customerPhone = ''
      
      // Order data with names for proper API processing
      const orderData = {
        items: orderItems.map(item => ({
          id: item.id,  // Use simple item id
          name: item.name, // Include name for API parsing
          quantity: item.quantity,
          price: item.price
        })),
        customerInfo: {
          name: customerName,
          phone: customerPhone || ''
        },
        totalAmount: total,
        orderType: orderType // Add order type (dine_in or take_away)
      }
      
      console.log('📊 Order details:', {
        customerName,
        total,
        itemCount: orderItems.length,
        items: orderData.items
      })
      
      // Use the new API to create the order
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(orderData)
      })
      
      const result = await response.json()
      
      if (!response.ok || !result.order) {
        throw new Error(result.error || 'Failed to create order')
      }
      
      console.log('✅ Order created:', result.order)
      
      // No customer info to save for anonymous orders
      
      // Save order data for other pages
      const completeOrderData = {
        id: result.order.order_number,  // Use order_number (SERIAL) instead of id
        order_number: result.order.order_number,
        verification_code: result.order.verification_code,
        status: result.order.status,
        total_amount: result.order.total_amount,
        created_at: result.order.created_at,
        items: orderItems
      }
      localStorage.setItem('lastOrderData', JSON.stringify(completeOrderData))
      
      // Clear the order data from sessionStorage and localStorage
      sessionStorage.removeItem('orderSummary')
      sessionStorage.removeItem('customerNotes')
      localStorage.removeItem('orderBasket') // Clear the basket from localStorage
      console.log('🗑️ Basket cleared from localStorage after order placement')
      
      console.log('🚀 Redirecting to order confirmation...')
      
      // Direct redirect without popup - with order_number and verification
      router.push(`/customer/order-number?orderNumber=${result.order.order_number}&verificationNumber=${result.order.verification_code}`)

    } catch (error) {
      console.error('❌ Error placing order:', error)
      setIsPlacingOrder(false)
      alert(`Failed to place order: ${error instanceof Error ? error.message : 'Please try again.'}`)
    }
  }

  return (
    <div className="min-h-screen">
      <div className="container mx-auto px-4 py-8">
          {/* Header */}
          <div className="text-center mb-8">
            <h1 className="text-3xl md:text-4xl font-black theme-text-secondary mb-4 tracking-wide">
              Order Summary
            </h1>
            <p className="text-lg font-medium theme-text-secondary-80 tracking-wide">
              Review your order and place it
            </p>
          </div>

        <div className="max-w-2xl mx-auto">
          {/* Order Items */}
          <div className="bg-white/95 rounded-2xl p-6 shadow-xl theme-border-secondary-30 mb-6 backdrop-blur-sm border">
            <h2 className="text-xl font-bold mb-6 text-black tracking-wide">
              Your Items
            </h2>
            
            <div className="space-y-4">
              {orderItems.map((item, index) => (
                <div key={index} className="flex justify-between items-center p-4 theme-bg-primary-10 rounded-xl theme-border-secondary-20 border">
                  <div>
                    <h4 className="font-bold text-black text-lg">{item.name}</h4>
                    <p className="text-sm text-black/70">Qty: {item.quantity}</p>
                  </div>
                  <span className="font-bold text-black text-lg">₹{item.price * item.quantity}</span>
                </div>
              ))}
            </div>
            
            <div className="mt-6 pt-6 theme-border-secondary-30 border-t">
              <div className="flex justify-between items-center">
                <span className="text-xl font-black text-black">Total:</span>
                <span className="text-xl font-black text-black">₹{total}</span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="space-y-4">
            <Link
              href="/customer/menu"
              className="block w-full py-4 text-center rounded-xl font-bold text-xl transition-all duration-300 hover:scale-105 hover:shadow-xl shadow-lg tracking-wide theme-bg-secondary theme-text-accent theme-bg-secondary-hover"
            >
              + ADD MORE
            </Link>
            
            {/* Order Type Buttons */}
            <div className="grid grid-cols-2 gap-4">
              <button
                onClick={() => handleSelectOrderType('dine_in')}
                disabled={selectedOrderType !== null}
                className={`py-4 rounded-xl font-bold text-xl text-white transition-all duration-300 hover:scale-105 hover:shadow-xl shadow-lg tracking-wide disabled:cursor-not-allowed ${
                  selectedOrderType === 'dine_in' 
                    ? 'bg-teal-800' 
                    : 'bg-black hover:bg-teal-900'
                }`}
              >
                {selectedOrderType === 'dine_in' ? 'Placing...' : 'Dine In'}
              </button>
              
              <button
                onClick={() => handleSelectOrderType('take_away')}
                disabled={selectedOrderType !== null}
                className={`py-4 rounded-xl font-bold text-xl text-white transition-all duration-300 hover:scale-105 hover:shadow-xl shadow-lg tracking-wide disabled:cursor-not-allowed ${
                  selectedOrderType === 'take_away' 
                    ? 'bg-teal-800' 
                    : 'bg-black hover:bg-teal-900'
                }`}
              >
                {selectedOrderType === 'take_away' ? 'Placing...' : 'Take Away'}
              </button>
            </div>
          </div>
          
          {/* Back to Menu Text Link */}
          <div className="mt-12 text-center">
            <Link
              href="/customer/menu"
              className="text-xl font-normal transition-all duration-300 hover:underline theme-text-secondary"
            >
              ← Back to Menu
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}