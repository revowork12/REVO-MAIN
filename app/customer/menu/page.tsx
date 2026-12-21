'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import MenuDisplay from '@/components/customer/MenuDisplay'
import ShopClosedMessage from '@/components/customer/ShopClosedMessage'
export default function MenuPage() {
  const router = useRouter()
  const [shopStatus, setShopStatus] = useState<'open' | 'closed' | 'loading'>('loading')

  // Load shop status
  useEffect(() => {
    loadShopStatus()
    
    // EFFICIENCY FIX: Real-time subscription for shop status (critical business rule)
    // Note: Shop status subscription is kept because customers MUST know if shop closes
    const subscription = supabase
      .channel('shop_status_changes')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'shop_status'
      }, (payload) => {
        const next =
          typeof (payload.new as any)?.status === 'string'
            ? ((payload.new as any).status === 'open' ? 'open' : 'closed')
            : typeof (payload.new as any)?.is_open === 'boolean'
              ? ((payload.new as any).is_open ? 'open' : 'closed')
              : null

        if (next) setShopStatus(next)
      })
      .subscribe()

    // Cleanup subscription on unmount
    return () => {
      subscription.unsubscribe()
    }
  }, [])

  const loadShopStatus = async () => {
    if (!supabase) {
      setShopStatus('closed') // Default to closed if no connection
      return
    }
    
    try {
      const { data, error } = await supabase.rpc('get_shop_status')
      
      if (error) {
        console.error('Shop status error:', error)
        setShopStatus('closed') // Default to closed on error
        return
      }

      // CRITICAL FIX: RPC returns boolean (true/false), not string ('open'/'closed')
      const isOpen = data === true
      const status = isOpen ? 'open' : 'closed'
      console.log('Shop status loaded:', { data, isOpen, status })
      setShopStatus(status)
    } catch (error) {
      console.error('Shop status error:', error)
      setShopStatus('closed') // Default to closed on exception
    }
  }

  const handleOrderComplete = (orderData: { items: Array<{ id: number, name: string, price: number, quantity: number }>, total: number }) => {
    // Navigate to order summary with the order data
    const orderSummary = {
      items: orderData.items,
      total: orderData.total,
      timestamp: new Date().toISOString()
    }
    
    // Store in sessionStorage to persist across navigation
    sessionStorage.setItem('orderSummary', JSON.stringify(orderSummary))
    
    // Navigate to order summary page
    router.push('/customer/order-summary')
  }

  // Show loading state
  if (shopStatus === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-primary mx-auto mb-6"></div>
          <p className="text-primary text-xl font-semibold tracking-wide">Loading Menu...</p>
        </div>
      </div>
    )
  }

  // Show shop closed message
  if (shopStatus === 'closed') {
    return (
      <div className="min-h-screen">
        <div className="container mx-auto px-6 py-12">
          {/* Header - Enhanced Minimalistic Design */}
          <div className="text-center mb-12 relative">
            {/* Decorative side elements */}
            <div className="flex items-center justify-center gap-6 mb-4">
              {/* Left decorative line */}
              <div className="hidden md:flex items-center gap-2">
                <div className="w-12 h-[2px] bg-primary/40 rounded-full"></div>
                <div className="w-2 h-2 rounded-full bg-primary"></div>
              </div>
              
              {/* Main Title */}
              <h1
                className="text-5xl md:text-7xl lg:text-8xl tracking-wide text-primary"
                style={{ fontFamily: "'DM Serif Display', serif" }}
              >
                RESTAURANT
              </h1>
              
              {/* Right decorative line */}
              <div className="hidden md:flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-primary"></div>
                <div className="w-12 h-[2px] bg-primary/40 rounded-full"></div>
              </div>
            </div>
            
            {/* Subtitle - MENU */}
            <h2 className="text-xl md:text-2xl lg:text-3xl font-bold tracking-[0.3em] mb-4 text-accent uppercase">
              MENU
            </h2>
            
            {/* Bottom decorative element */}
            <div className="flex items-center justify-center gap-2">
              <div className="w-8 h-[2px] bg-primary/30 rounded-full"></div>
              <div className="w-24 h-1 rounded-full bg-primary shadow-md"></div>
              <div className="w-8 h-[2px] bg-primary/30 rounded-full"></div>
            </div>
            
            {/* Corner accents - top */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-1 h-8 bg-gradient-to-b from-primary/20 to-transparent rounded-full"></div>
          </div>

          {/* Shop Closed Message */}
          <div className="text-center py-16">
            <div className="bg-white/95 rounded-2xl p-8 shadow-xl border border-primary/30 mx-auto max-w-md backdrop-blur-sm">
              <h3 className="text-3xl font-black text-[#964B00] mb-4">We're Closed</h3>
              <p className="text-lg text-black mb-6 font-medium">
                Sorry, we're currently closed. Please check back later!
              </p>
              <div className="text-md text-black font-semibold">
                <p>📅 <strong>WED - MON</strong></p>
                <p>🕐 <strong>5PM</strong> onwards</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Show the menu
  return (
    <div className="min-h-screen py-12">
      <div className="container mx-auto px-6">
        {/* Header - Enhanced Minimalistic Design */}
        <div className="text-center mb-12 relative">
          {/* Decorative side elements */}
          <div className="flex items-center justify-center gap-6 mb-4">
            {/* Left decorative line */}
            <div className="hidden md:flex items-center gap-2">
              <div className="w-12 h-[2px] bg-primary/40 rounded-full"></div>
              <div className="w-2 h-2 rounded-full bg-primary"></div>
            </div>
            
            {/* Main Title - RESTAURANT */}
            <h1
              className="text-5xl md:text-7xl lg:text-8xl tracking-wide text-primary"
              style={{ fontFamily: "'DM Serif Display', serif" }}
            >
              RESTAURANT
            </h1>
            
            {/* Right decorative line */}
            <div className="hidden md:flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-primary"></div>
              <div className="w-12 h-[2px] bg-primary/40 rounded-full"></div>
            </div>
          </div>
          
          {/* Subtitle - MENU */}
          <h2 className="text-xl md:text-2xl lg:text-3xl font-bold tracking-[0.3em] mb-4 text-accent uppercase">
            MENU
          </h2>
          
          {/* Bottom decorative element */}
          <div className="flex items-center justify-center gap-2">
            <div className="w-8 h-[2px] bg-primary/30 rounded-full"></div>
            <div className="w-24 h-1 rounded-full bg-primary shadow-md"></div>
            <div className="w-8 h-[2px] bg-primary/30 rounded-full"></div>
          </div>
          
          {/* Corner accents - top */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-1 h-8 bg-gradient-to-b from-primary/20 to-transparent rounded-full"></div>
        </div>

        {/* Menu Display Component */}
        <MenuDisplay onOrderComplete={handleOrderComplete} />
      </div>
    </div>
  )
}