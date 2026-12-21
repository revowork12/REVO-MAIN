'use client'
import Link from 'next/link'
import { useEffect, useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { OrderSystem, type OrderData } from '@/lib/orderSystem'
import { SecurityManager } from '@/lib/security'

export default function OrderNumber() {
  const router = useRouter()
  const [orderData, setOrderData] = useState<OrderData | null>(null)
  const [showNumbers, setShowNumbers] = useState(false)
  const [showButton, setShowButton] = useState(false)
  const [isPlacingOrder, setIsPlacingOrder] = useState(false)
  
  // Use useRef to prevent duplicate order creation across React strict mode double-renders
  const orderCreationAttempted = useRef(false)

  useEffect(() => {
    // Only run on client side to avoid SSR issues
    if (typeof window === 'undefined') return

    // Security: Check rate limiting for order creation
    const clientId = SecurityManager.generateSecureToken().slice(0, 16) // Use first 16 chars as client ID
    if (!SecurityManager.checkOrderCreationRateLimit(clientId)) {
      console.warn('Security: Order creation rate limit exceeded')
      alert('Too many orders created recently. Please wait a moment before creating another order.')
      window.location.href = '/customer/menu'
      return
    }

    // Get the actual order from URL params or localStorage
    try {
      const urlParams = new URLSearchParams(window.location.search)
      const orderNumber = urlParams.get('orderNumber')
      const verificationNumber = urlParams.get('verificationNumber')

      if (orderNumber && verificationNumber) {
        setOrderData({
          orderNumber: parseInt(orderNumber),
          verificationNumber: verificationNumber,
          timestamp: new Date().toISOString()
        })
        setShowNumbers(true)
        setShowButton(true)
        return
      }

      const pendingOrderStr = sessionStorage.getItem('pendingOrder')
      if (pendingOrderStr && !orderCreationAttempted.current) {
        // CRITICAL FIX: Use ref to prevent duplicate orders in React Strict Mode
        orderCreationAttempted.current = true
        
        // Pending order exists: create it now to get real numbers
        setIsPlacingOrder(true)
        const pendingOrder = JSON.parse(pendingOrderStr)

        const orderPayload = {
          items: pendingOrder.items.map((item: any) => ({
            id: item.id,
            name: item.name,
            quantity: item.quantity,
            price: item.price
          })),
          customerInfo: {
            name: 'Customer',
            phone: ''
          },
          totalAmount: pendingOrder.total,
          orderType: pendingOrder.orderType
        }

        fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(orderPayload),
        })
          .then((res) => {
            if (!res.ok) throw new Error('Failed to place order')
            return res.json()
          })
          .then((result) => {
            const orderNum = result.order?.order_number
            const verificationNum = result.order?.verification_code
            if (!orderNum || !verificationNum) throw new Error('Invalid order response')

            setOrderData({
              orderNumber: parseInt(orderNum),
              verificationNumber: verificationNum,
              timestamp: new Date().toISOString()
            })

            localStorage.setItem('lastOrderData', JSON.stringify({
              orderNumber: orderNum,
              verificationNumber: verificationNum
            }))

            // CRITICAL: Clear pending order immediately after successful creation
            sessionStorage.removeItem('pendingOrder')
            sessionStorage.removeItem('orderSummary')
            localStorage.removeItem('orderBasket')
            
            setShowNumbers(true)
            setShowButton(true)
            setIsPlacingOrder(false)
          })
          .catch((err) => {
            console.error('Failed to create order:', err)
            // Reset ref on failure to allow retry
            orderCreationAttempted.current = false
            setIsPlacingOrder(false)
            alert('Failed to place order. Please try again.')
          })

        return
      }

      // CRITICAL FIX: Don't load old order data from localStorage
      // This prevents showing stale/old order numbers when a new order is being placed
      const savedOrder = localStorage.getItem('lastOrderData')
      if (savedOrder) {
        console.warn('⚠️ Found old order data in localStorage, clearing it to prevent confusion')
        localStorage.removeItem('lastOrderData')
      }

      // No order data found
      setShowNumbers(true)
      setShowButton(true)
      return
    } catch (error) {
      console.error('Failed to load order data:', error)
    }

    // Trigger fade-in animations (reduced delays for faster display)
    const numberTimer = setTimeout(() => {
      setShowNumbers(true)
    }, 100)

    // Show button quickly after numbers
    const buttonTimer = setTimeout(() => {
      setShowButton(true)
    }, 200)

    return () => {
      clearTimeout(numberTimer)
      clearTimeout(buttonTimer)
    }
  }, [])

  const handleTrackOrder = async () => {
    if (isPlacingOrder) return
    
    if (orderData?.orderNumber && orderData?.verificationNumber) {
      router.push(`/customer/track-order?orderNumber=${orderData.orderNumber}&verificationNumber=${orderData.verificationNumber}`)
    } else {
      alert('Order details not ready yet. Please wait a moment.')
    }
  }

  return (
    <div className="min-h-screen">
      <div className="container mx-auto px-4 py-8">
          <div className="max-w-2xl mx-auto text-center">
            {/* Success Animation/Icon */}
            <div className="mb-8">
              <div className="inline-flex items-center justify-center w-28 h-28 bg-green-500 rounded-full mb-6 animate-pulse shadow-xl" role="img" aria-label="Order confirmed">
                <span className="text-5xl text-white" aria-hidden="true">✓</span>
              </div>
            </div>

            {/* Success Message */}
            <h1 className="text-4xl md:text-5xl font-black mb-12 uppercase tracking-wider theme-text-secondary">
              ORDER CONFIRMED
            </h1>

            {/* Order Information Card */}
            <div className="bg-white/95 rounded-2xl p-8 shadow-xl theme-border-secondary-30 mb-8 backdrop-blur-sm border">
              <h2 className="text-2xl font-bold text-black mb-8">
                <span role="img" aria-label="celebration">🎉</span> Thank you for your order!
              </h2>
              <p className="text-lg text-black mb-12 font-medium leading-relaxed">
                Your delicious order has been placed successfully. Our team will prepare it with love and care!
              </p>

              {/* Order Numbers with Fade-in Animation */}
              <div className={`space-y-4 transition-all duration-1000 ${showNumbers ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
                {/* Order Number */}
                <div className="rounded-xl p-6" style={{ backgroundColor: 'rgba(225, 221, 214, 0.2)', borderWidth: '2px', borderColor: 'rgba(10, 92, 103, 0.3)' }}>
                  <div className="text-sm font-bold text-black uppercase tracking-wider mb-2">
                    Order Number
                  </div>
                  <div className="text-4xl font-black text-black" aria-label={`Order number ${orderData?.orderNumber}`}>
                    #{orderData?.orderNumber || '---'}
                  </div>
                </div>

                {/* Verification Number */}
                <div className="rounded-xl p-6" style={{ backgroundColor: 'rgba(225, 221, 214, 0.2)', borderWidth: '2px', borderColor: 'rgba(10, 92, 103, 0.3)' }}>
                  <div className="text-sm font-bold text-black uppercase tracking-wider mb-2">
                    Verification Number
                  </div>
                  <div className="text-4xl font-black text-black" aria-label={`Verification number ${orderData?.verificationNumber}`}>
                    {orderData?.verificationNumber || '-----'}
                  </div>
                </div>
              </div>
            </div>

            {/* Track Order Button with Slide-up Animation */}
            <div 
              className={`text-center transition-all duration-500 ${
                showButton 
                  ? 'opacity-100 translate-y-0' 
                  : 'opacity-0 translate-y-8'
              }`}
            >
              {/* Track Order Button */}
              <button
                onClick={handleTrackOrder}
                disabled={isPlacingOrder}
                className="inline-block px-10 py-4 rounded-xl font-bold hover:scale-105 active:scale-95 hover:shadow-xl transition-all duration-200 focus:outline-none focus:ring-2 shadow-lg tracking-wide text-lg theme-bg-secondary theme-text-accent theme-bg-secondary-hover disabled:opacity-50 disabled:cursor-not-allowed"
                role="button"
                aria-label="Track your order status"
              >
                {isPlacingOrder ? 'Placing Order...' : 'Track Order'}
              </button>
            </div>
          </div>
        </div>
      </div>
  )
}
