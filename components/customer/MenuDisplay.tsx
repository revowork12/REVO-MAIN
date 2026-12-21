'use client'

import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { supabase } from '@/lib/supabase'

interface MenuItem {
  id: number
  name: string
  price: number
  description?: string
  is_available: boolean
  category?: string
}

interface MenuDisplayProps {
  onOrderComplete: (orderData: { items: Array<{ id: number, name: string, price: number, quantity: number }>, total: number }) => void
}

export default function MenuDisplay({ onOrderComplete }: MenuDisplayProps) {
  const [activeCategory, setActiveCategory] = useState<string>('starters')
  const [orderBasket, setOrderBasket] = useState<Array<{ id: number, name: string, price: number, quantity: number }>>([])
  const [showStickyTab, setShowStickyTab] = useState(true)
  const [allMenuItems, setAllMenuItems] = useState<MenuItem[]>([]) // Store all items
  const [isLoading, setIsLoading] = useState(true)
  const [activeCardId, setActiveCardId] = useState<number | null>(null)
  const [shopStatus, setShopStatus] = useState<'open' | 'closed'>('open')

  // Load basket from localStorage on mount
  useEffect(() => {
    const savedBasket = localStorage.getItem('orderBasket')
    if (savedBasket) {
      try {
        const parsedBasket = JSON.parse(savedBasket)
        setOrderBasket(parsedBasket)
      } catch (error) {
        console.error('Error loading basket from localStorage:', error)
      }
    }
  }, [])

  // EFFICIENCY FIX: Debounce localStorage writes to reduce I/O
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (orderBasket.length > 0) {
        localStorage.setItem('orderBasket', JSON.stringify(orderBasket))
      } else {
        localStorage.removeItem('orderBasket')
      }
    }, 500) // 500ms debounce

    return () => clearTimeout(timeoutId)
  }, [orderBasket])
  
  // EFFICIENCY FIX: Memoize filtered items to prevent re-computation on every render
  const menuItems = useMemo(() => {
    return allMenuItems.filter(item => 
      item.category?.toLowerCase() === activeCategory.toLowerCase()
    )
  }, [allMenuItems, activeCategory])

  const hasLoadedInitialShopStatus = useRef(false)

  // EFFICIENCY FIX: Load menu items once on mount, no real-time subscription
  // Menu changes are infrequent (owner updates only), customers can refresh browser
  useEffect(() => {
    console.log('[MenuDisplay] Component mounted, initializing...')
    loadCategories()
    loadAllMenuItems()

    const loadInitialShopStatus = async () => {
      console.log('[MenuDisplay] Loading initial shop status...')
      try {
        const { data, error } = await supabase.rpc('get_shop_status')
        console.log('[MenuDisplay] RPC response:', { data, error })
        
        if (error) {
          console.error('[MenuDisplay] get_shop_status error:', error)
          return
        }
        
        // RPC now returns boolean (true/false), not string ('open'/'closed')
        const isOpen = data === true
        const initial = isOpen ? 'open' : 'closed'
        console.log('[MenuDisplay] RPC returned boolean:', data, '→ status:', initial)
        setShopStatus(initial)
        hasLoadedInitialShopStatus.current = true
      } catch (err) {
        console.error('[MenuDisplay] get_shop_status exception:', err)
      }
    }

    loadInitialShopStatus()

    console.log('[MenuDisplay] Setting up Realtime subscription...')
    
    // REALTIME (no polling): subscribe to shop_status table changes
    const channel = supabase
      .channel('shop_status_realtime_channel')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'shop_status' },
        (payload) => {
          console.log('[MenuDisplay] 🔔 Realtime event received!', payload)
          
          // The column is 'is_open' (boolean), not 'status' (string)
          if (payload.new && typeof (payload.new as any).is_open === 'boolean') {
            const isOpen = (payload.new as any).is_open
            const next = isOpen ? 'open' : 'closed'
            
            console.log('[MenuDisplay] is_open:', isOpen, '→ status:', next)

            setShopStatus((prev) => {
              console.log('[MenuDisplay] Status change:', prev, '→', next)
              // Only alert if we've already loaded once and the status actually changed
              if (hasLoadedInitialShopStatus.current && prev !== next) {
                console.log('[MenuDisplay] Showing alert to user')
                alert(next === 'closed'
                  ? '🚫 The shop has been closed. You can no longer place orders.'
                  : '✅ The shop is now open! You can place orders.'
                )
              }
              return next
            })
          } else {
            console.warn('[MenuDisplay] Could not parse is_open from payload:', payload.new)
          }
        }
      )
      .subscribe((status) => {
        console.log('[MenuDisplay] Subscription status:', status)
        if (status === 'SUBSCRIBED') {
          console.log('[MenuDisplay] ✅ Successfully subscribed to shop_status changes!')
        } else if (status === 'CHANNEL_ERROR') {
          console.error('[MenuDisplay] ❌ Realtime channel error. Check RLS policies.')
        } else if (status === 'TIMED_OUT') {
          console.error('[MenuDisplay] ⏱️ Subscription timed out')
        } else if (status === 'CLOSED') {
          console.warn('[MenuDisplay] 🔌 Subscription closed')
        }
      })

    console.log('[MenuDisplay] Realtime channel created:', channel)

    return () => {
      console.log('[MenuDisplay] Cleaning up subscription...')
      supabase.removeChannel(channel)
    }
  }, [])

  const loadCategories = async () => {
    try {
      const response = await fetch('/api/categories?active_only=true')
      const result = await response.json()
      
      if (response.ok && result.categories) {
        const categoryNames = result.categories.map((cat: any) => cat.name)
        setCategories(categoryNames)
        if (categoryNames.length > 0) {
          setActiveCategory(categoryNames[0].toLowerCase())
        }
      } else {
        console.error('Error loading categories:', result.error)
      }
    } catch (error) {
      console.error('Error loading categories:', error)
    } finally {
      setLoadingCategories(false)
    }
  }

  const loadAllMenuItems = async () => {
    try {
      const response = await fetch('/api/menu', {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache'
        }
      })
      const result = await response.json()
      
      if (response.ok && result.menuItems) {
        // Sort items: available first, then unavailable at the end
        const sortedItems = result.menuItems.sort((a: MenuItem, b: MenuItem) => {
          if (a.is_available && !b.is_available) return -1
          if (!a.is_available && b.is_available) return 1
          return 0
        })
        setAllMenuItems(sortedItems)
      } else {
        console.error('Error loading menu:', result.error)
      }
    } catch (error) {
      console.error('Error loading menu:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const addToBasket = (item: MenuItem) => {
    // Don't allow adding unavailable items to basket
    if (!item.is_available) {
      return
    }
    
    setOrderBasket(prev => {
      // Check if item with same name already exists
      const existingItemIndex = prev.findIndex(
        basketItem => basketItem.name === item.name
      )
      
      if (existingItemIndex >= 0) {
        // Item exists, increment quantity
        const updatedBasket = [...prev]
        updatedBasket[existingItemIndex] = {
          ...updatedBasket[existingItemIndex],
          quantity: updatedBasket[existingItemIndex].quantity + 1
        }
        return updatedBasket
      } else {
        // Item doesn't exist, add new item
        const newItem = {
          id: item.id,
          name: item.name,
          price: item.price,
          quantity: 1
        }
        return [...prev, newItem]
      }
    })
  }

  const removeFromBasket = (basketItemId: number) => {
    setOrderBasket(prev => prev.filter(item => item.id !== basketItemId))
  }

  const getTotalAmount = () => {
    return orderBasket.reduce((total, item) => total + (item.price * item.quantity), 0)
  }

  // Scroll detection to hide/show sticky tab
  useEffect(() => {
    const handleScroll = () => {
      const orderSection = document.getElementById('order-section')
      if (orderSection) {
        const rect = orderSection.getBoundingClientRect()
        const isOrderSectionVisible = rect.top <= window.innerHeight && rect.bottom >= 0
        setShowStickyTab(!isOrderSectionVisible)
      }
    }

    window.addEventListener('scroll', handleScroll)
    handleScroll() // Check initial state
    
    return () => window.removeEventListener('scroll', handleScroll)
  }, [orderBasket.length])

  const handlePlaceOrder = () => {
    console.log('Place Order clicked. Current shop status:', shopStatus)
    
    // SECURITY: Check if shop is open before allowing order
    if (shopStatus === 'closed') {
      alert('Sorry! The shop is currently closed. Please come back when we are open.')
      return
    }
    
    if (orderBasket.length > 0) {
      onOrderComplete({ items: orderBasket, total: getTotalAmount() })
    } else {
      alert('Your cart is empty. Please add items before placing an order.')
    }
  }

  // Define new categories with glass morphism tabs
  const [categories, setCategories] = useState<string[]>([])
  const [loadingCategories, setLoadingCategories] = useState(true)

  // Use memoized filtered items (already computed above)
  const currentItems = menuItems

  // Show loading state
  if (isLoading || loadingCategories) {
    return (
      <div className="space-y-8 pb-4">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-secondary mx-auto mb-4"></div>
          <p className="text-accent">Loading menu...</p>
        </div>
      </div>
    )
  }

  if (categories.length === 0) {
    return (
      <div className="space-y-8 pb-4">
        <div className="text-center">
          <p className="text-accent text-lg">No categories available yet. Please contact the owner.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4 pb-4">
      {/* Menu Description */}
      <div className="text-center mb-6 px-6">
        <p className="text-lg md:text-xl font-medium text-black tracking-wide">
          Choose your favorite items from the menu
        </p>
      </div>

      {/* Horizontally Scrollable Glass Morphism Category Tabs */}
      <div className="relative mb-8 w-screen -mx-6 md:w-auto md:mx-0">
        {/* Left fade (olive -> transparent) */}
        <div
          className="pointer-events-none absolute left-0 top-0 bottom-0 w-10 md:hidden z-20"
          style={{
            background: 'linear-gradient(90deg, rgba(86, 107, 48, 0.95) 0%, rgba(86, 107, 48, 0.0) 100%)',
          }}
        />
        {/* Right fade (olive -> transparent) */}
        <div
          className="pointer-events-none absolute right-0 top-0 bottom-0 w-10 md:hidden z-20"
          style={{
            background: 'linear-gradient(270deg, rgba(86, 107, 48, 0.95) 0%, rgba(86, 107, 48, 0.0) 100%)',
          }}
        />

        <div 
          className="flex gap-3 overflow-x-auto scrollbar-hide pb-2 px-6 md:px-4"
          style={{
            scrollBehavior: 'smooth',
            scrollbarWidth: 'none', /* Firefox */
            msOverflowStyle: 'none', /* IE and Edge */
            WebkitOverflowScrolling: 'touch',
            scrollSnapType: 'x mandatory',
          }}
        >
          {categories.map((category) => {
            const isActive = activeCategory === category.toLowerCase().replace(' ', ' ')
            return (
              <button
                key={category}
                onClick={(e) => {
                  const categoryName = category.toLowerCase().replace(' ', ' ')
                  setActiveCategory(categoryName)
                  // Improved centering: use requestAnimationFrame for better sync
                  const button = e.currentTarget
                  requestAnimationFrame(() => {
                    // Check if button still exists (not unmounted)
                    if (!button || !button.parentElement) return
                    
                    const container = button.parentElement
                    const buttonRect = button.getBoundingClientRect()
                    const containerRect = container.getBoundingClientRect()
                    const buttonCenter = button.offsetLeft + (button.offsetWidth / 2)
                    const containerCenter = container.scrollLeft + (containerRect.width / 2)
                    const scrollTo = buttonCenter - (containerRect.width / 2)
                    
                    container.scrollTo({ 
                      left: Math.max(0, scrollTo), 
                      behavior: 'smooth' 
                    })
                  })
                }}
                className={`
                  relative px-6 py-3 rounded-[20px] font-medium text-sm transition-all duration-300 ease-out
                  whitespace-nowrap flex-shrink-0 min-w-max overflow-visible group
                  snap-start
                  ${isActive 
                    ? 'text-white scale-[1.02] z-10' 
                    : 'text-white/80 hover:scale-[1.01] hover:text-white'
                  }
                `}
                style={{
                  background: isActive 
                    ? 'linear-gradient(135deg, rgba(255,255,255,0.4) 0%, rgba(255,255,255,0.25) 50%, rgba(255,255,255,0.3) 100%)'
                    : 'linear-gradient(135deg, rgba(255,255,255,0.2) 0%, rgba(255,255,255,0.1) 50%, rgba(255,255,255,0.15) 100%)',
                  backdropFilter: isActive 
                    ? 'blur(40px) saturate(200%) contrast(120%)' 
                    : 'blur(30px) saturate(180%) contrast(110%)',
                  WebkitBackdropFilter: isActive 
                    ? 'blur(40px) saturate(200%) contrast(120%)' 
                    : 'blur(30px) saturate(180%) contrast(110%)',
                  border: '0.5px solid rgba(255,255,255,0.6)',
                  boxShadow: isActive
                    ? `
                      0 8px 32px -4px rgba(0,0,0,0.12),
                      0 2px 8px -2px rgba(0,0,0,0.08),
                      inset 0 2px 4px 0 rgba(255,255,255,0.8),
                      inset 0 -2px 4px 0 rgba(0,0,0,0.05),
                      inset -2px 0 4px 0 rgba(255,255,255,0.5),
                      inset 2px 0 4px 0 rgba(255,255,255,0.5)
                    `
                    : `
                      0 4px 16px -2px rgba(0,0,0,0.08),
                      0 2px 4px -1px rgba(0,0,0,0.04),
                      inset 0 1px 2px 0 rgba(255,255,255,0.6),
                      inset 0 -1px 2px 0 rgba(0,0,0,0.03)
                    `,
                  filter: isActive ? 'brightness(1.05)' : 'brightness(1)',
                  transform: isActive ? 'translateY(-1px)' : 'translateY(0)',
                }}
              >
                {/* Realistic edge refraction - top edge */}
                <div 
                  className="absolute top-0 left-4 right-4 h-[2px] opacity-80"
                  style={{
                    background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.9) 30%, rgba(255,255,255,0.95) 50%, rgba(255,255,255,0.9) 70%, transparent 100%)',
                    filter: 'blur(0.5px)',
                  }}
                />
                
                {/* Bottom edge subtle highlight */}
                <div 
                  className="absolute bottom-0 left-4 right-4 h-[1px] opacity-40"
                  style={{
                    background: 'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.15) 50%, transparent 100%)',
                  }}
                />
                
                {/* Corner glow - top left with thickness */}
                <div 
                  className="absolute top-0 left-0 w-12 h-12 rounded-tl-[20px] pointer-events-none"
                  style={{
                    background: 'radial-gradient(circle at top left, rgba(255,255,255,0.7) 0%, rgba(255,255,255,0.4) 30%, transparent 70%)',
                    filter: 'blur(1px)',
                  }}
                />
                
                {/* Corner glow - top right with edge catch */}
                <div 
                  className="absolute top-0 right-0 w-12 h-12 rounded-tr-[20px] pointer-events-none"
                  style={{
                    background: 'radial-gradient(circle at top right, rgba(255,255,255,0.65) 0%, rgba(255,255,255,0.35) 30%, transparent 70%)',
                    filter: 'blur(1px)',
                  }}
                />
                
                {/* Corner glow - bottom left */}
                <div 
                  className="absolute bottom-0 left-0 w-10 h-10 rounded-bl-[20px] pointer-events-none opacity-60"
                  style={{
                    background: 'radial-gradient(circle at bottom left, rgba(255,255,255,0.5) 0%, rgba(255,255,255,0.2) 40%, transparent 70%)',
                  }}
                />
                
                {/* Corner glow - bottom right */}
                <div 
                  className="absolute bottom-0 right-0 w-10 h-10 rounded-br-[20px] pointer-events-none opacity-60"
                  style={{
                    background: 'radial-gradient(circle at bottom right, rgba(255,255,255,0.5) 0%, rgba(255,255,255,0.2) 40%, transparent 70%)',
                  }}
                />
                
                {/* Side edge reflections */}
                <div 
                  className="absolute top-4 bottom-4 left-0 w-[1px] opacity-70"
                  style={{
                    background: 'linear-gradient(180deg, transparent 0%, rgba(255,255,255,0.6) 50%, transparent 100%)',
                  }}
                />
                <div 
                  className="absolute top-4 bottom-4 right-0 w-[1px] opacity-70"
                  style={{
                    background: 'linear-gradient(180deg, transparent 0%, rgba(255,255,255,0.6) 50%, transparent 100%)',
                  }}
                />
                
                {/* Frosted texture with subtle noise */}
                <div 
                  className="absolute inset-0 rounded-[20px] opacity-30 mix-blend-overlay pointer-events-none"
                  style={{
                    backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 400 400' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`,
                    backgroundSize: '200px 200px',
                  }}
                />
                
                {/* Specular highlight - dynamic light reflection */}
                <div 
                  className={`absolute inset-0 rounded-[20px] pointer-events-none transition-opacity duration-500 ${isActive ? 'opacity-40' : 'opacity-20'}`}
                  style={{
                    background: 'linear-gradient(125deg, transparent 0%, rgba(255,255,255,0.4) 45%, rgba(255,255,255,0.6) 50%, rgba(255,255,255,0.4) 55%, transparent 100%)',
                    backgroundSize: '200% 100%',
                    animation: isActive ? 'shimmer 3s ease-in-out infinite' : 'none',
                  }}
                />
                
                {/* Active state - liquid glass thickening effect */}
                {isActive && (
                  <>
                    {/* Brighter, clearer glass overlay */}
                    <div 
                      className="absolute inset-0 rounded-[20px] animate-[pulse_2s_ease-in-out_infinite]"
                      style={{
                        background: 'radial-gradient(ellipse at center, rgba(255,255,255,0.25) 0%, rgba(255,255,255,0.15) 50%, transparent 100%)',
                      }}
                    />
                    
                    {/* Liquid ripple effect */}
                    <div 
                      className="absolute inset-0 rounded-[20px]"
                      style={{
                        background: 'radial-gradient(circle at 50% 50%, rgba(255,255,255,0.3) 0%, transparent 60%)',
                        transform: 'scale(0.95)',
                        transition: 'all 0.6s cubic-bezier(0.34, 1.56, 0.64, 1)',
                      }}
                    />
                  </>
                )}
                
                {/* Text with enhanced clarity through glass */}
                <span 
                  className="relative z-20"
                  style={{
                    textShadow: isActive 
                      ? '0 1px 3px rgba(255,255,255,0.8), 0 2px 8px rgba(0,0,0,0.15)' 
                      : '0 1px 2px rgba(255,255,255,0.6), 0 1px 4px rgba(0,0,0,0.1)',
                    fontWeight: isActive ? '600' : '500',
                    letterSpacing: '0.01em',
                  }}
                >
                  {category}
                </span>
              </button>
            )
          })}
        </div>
        
        {/* Gradient fade on edges for better visual indication */}
        <div className="absolute left-0 top-0 bottom-0 w-8 bg-gradient-to-r from-[#566B30]/60 to-transparent pointer-events-none z-10"></div>
        <div className="absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-[#566B30]/60 to-transparent pointer-events-none z-10"></div>
      </div>
      
      {/* Add CSS for hiding scrollbar and glass animations */}
      <style jsx>{`
        .scrollbar-hide {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
        .scrollbar-hide::-webkit-scrollbar {
          display: none;
        }
        
        @keyframes shimmer {
          0% {
            background-position: -200% 0;
          }
          50% {
            background-position: 200% 0;
          }
          100% {
            background-position: -200% 0;
          }
        }
        
        @keyframes pulse {
          0%, 100% {
            opacity: 1;
          }
          50% {
            opacity: 0.7;
          }
        }
      `}</style>

      {/* Menu Items Grid */}
      {currentItems.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {currentItems.map((item) => (
            <MenuItemCard 
              key={item.id} 
              item={item} 
              onAddToBasket={addToBasket}
              isActive={activeCardId === item.id}
              onCardHover={setActiveCardId}
            />
          ))}
        </div>
      ) : (
        <div className="text-center py-16">
          <div 
            className="bg-white/20 backdrop-blur-lg rounded-2xl p-8 mx-auto max-w-md border border-white/30"
            style={{
              backdropFilter: 'blur(20px)',
              WebkitBackdropFilter: 'blur(20px)',
            }}
          >
            <h3 className="text-2xl font-bold text-white mb-4">Coming Soon!</h3>
            <p className="text-white/80">This category is being prepared for you.</p>
          </div>
        </div>
      )}

      {/* Sticky Order Tab at Bottom - Premium Glass Effect */}
      {orderBasket.length > 0 && showStickyTab && (
        <div 
          onClick={() => {
            document.getElementById('order-section')?.scrollIntoView({ 
              behavior: 'auto', // Instant scroll, no delay
              block: 'start'
            })
          }}
          className="fixed bottom-0 left-0 right-0 z-50 cursor-pointer transition-all duration-300"
          style={{
            background: 'linear-gradient(180deg, rgba(10, 92, 103, 0.65) 0%, rgba(10, 92, 103, 0.7) 50%, rgba(10, 92, 103, 0.75) 100%)',
            backdropFilter: 'blur(40px) saturate(200%) contrast(120%)',
            WebkitBackdropFilter: 'blur(40px) saturate(200%) contrast(120%)',
            borderTop: '1px solid rgba(225, 221, 214, 0.4)',
            boxShadow: `
              0 -4px 24px rgba(0, 0, 0, 0.15),
              0 -1px 4px rgba(0, 0, 0, 0.1),
              inset 0 1px 0 rgba(255, 255, 255, 0.15),
              inset 0 -1px 0 rgba(0, 0, 0, 0.05)
            `
          }}
        >
          {/* Top edge refraction glow */}
          <div 
            className="absolute top-0 left-0 right-0 h-[2px] opacity-60 pointer-events-none"
            style={{
              background: 'linear-gradient(90deg, transparent 0%, rgba(225, 221, 214, 0.8) 20%, rgba(225, 221, 214, 0.9) 50%, rgba(225, 221, 214, 0.8) 80%, transparent 100%)',
              filter: 'blur(1px)',
            }}
          />
          
          {/* Enhanced Corner Reflections */}
          <div 
            className="absolute top-0 left-0 w-32 h-full pointer-events-none opacity-70"
            style={{
              background: 'radial-gradient(ellipse 120% 100% at left, rgba(225, 221, 214, 0.6) 0%, rgba(225, 221, 214, 0.3) 30%, transparent 70%)',
              mixBlendMode: 'overlay',
            }}
          />
          <div 
            className="absolute top-0 right-0 w-32 h-full pointer-events-none opacity-70"
            style={{
              background: 'radial-gradient(ellipse 120% 100% at right, rgba(225, 221, 214, 0.6) 0%, rgba(225, 221, 214, 0.3) 30%, transparent 70%)',
              mixBlendMode: 'overlay',
            }}
          />
          
          {/* Extra corner highlights for glass depth */}
          <div 
            className="absolute top-0 left-0 w-20 h-full pointer-events-none opacity-50"
            style={{
              background: 'linear-gradient(90deg, rgba(255, 255, 255, 0.25) 0%, transparent 100%)',
              mixBlendMode: 'soft-light',
            }}
          />
          <div 
            className="absolute top-0 right-0 w-20 h-full pointer-events-none opacity-50"
            style={{
              background: 'linear-gradient(270deg, rgba(255, 255, 255, 0.25) 0%, transparent 100%)',
              mixBlendMode: 'soft-light',
            }}
          />
          
          {/* Frosted texture overlay */}
          <div 
            className="absolute inset-0 opacity-20 mix-blend-overlay pointer-events-none"
            style={{
              backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 400 400' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`,
              backgroundSize: '180px 180px',
            }}
          />
          
          {/* Specular highlight - subtle shimmer */}
          <div 
            className="absolute inset-0 pointer-events-none opacity-25"
            style={{
              background: 'linear-gradient(110deg, transparent 0%, rgba(255,255,255,0.3) 45%, rgba(255,255,255,0.5) 50%, rgba(255,255,255,0.3) 55%, transparent 100%)',
              backgroundSize: '200% 100%',
              animation: 'shimmer 8s ease-in-out infinite',
            }}
          />

          <div className="container mx-auto px-4 py-4 relative z-10">
            <div className="flex items-center justify-between relative">
              <div className="flex items-center space-x-3 mr-0 md:mr-0">
                <div 
                  className="rounded-full w-8 h-8 flex items-center justify-center font-bold text-sm text-secondary shadow-lg"
                  style={{
                    background: 'rgba(225, 221, 214, 0.95)',
                    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.2), inset 0 1px 0 rgba(255,255,255,0.5)',
                  }}
                >
                  {orderBasket.reduce((total, item) => total + item.quantity, 0)}
                </div>
                <span 
                  className="font-bold text-lg text-right md:text-center"
                  style={{
                    color: '#E1DDD6',
                    textShadow: '0 1px 3px rgba(0,0,0,0.3), 0 0 8px rgba(225, 221, 214, 0.4)',
                  }}
                >
                  Your Order
                </span>
              </div>
              
              {/* Center Down Arrow */}
              <div className="absolute left-1/2 transform -translate-x-1/2 flex items-center justify-center">
                <div 
                  className="rounded-full w-12 h-12 flex items-center justify-center"
                  style={{
                    background: 'rgba(225, 221, 214, 0.95)',
                    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.25), inset 0 1px 0 rgba(255,255,255,0.6)',
                  }}
                >
                  <svg 
                    className="w-6 h-6"
                    fill="none" 
                    stroke="#566B30"
                    viewBox="0 0 24 24"
                    style={{
                      filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.2))',
                    }}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                  </svg>
                </div>
              </div>
              
              <div className="flex items-center space-x-4">
                <span 
                  className="text-2xl font-black"
                  style={{
                    color: '#E1DDD6',
                    textShadow: '0 1px 3px rgba(0,0,0,0.3), 0 0 12px rgba(225, 221, 214, 0.5)',
                  }}
                >
                  ₹{getTotalAmount()}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Your Order Section */}
      {orderBasket.length > 0 && (
        <div id="order-section" className="bg-white rounded-xl p-8 shadow-2xl mt-12">
          <h2 className="text-4xl font-black mb-8 text-center text-accent">
            Your Order
          </h2>
          
          {/* Order Items */}
          <div className="space-y-6 mb-8">
            {orderBasket.map((basketItem) => (
              <div key={basketItem.id} className="flex items-center justify-between p-6 bg-secondary/10 rounded-2xl">
                <div className="flex-1">
                  <h4 className="font-bold text-accent text-lg">{basketItem.name}</h4>
                  <p className="text-sm text-accent/70">Quantity: {basketItem.quantity}</p>
                </div>
                
                <div className="flex items-center space-x-4">
                  <span className="font-bold text-lg" style={{ color: '#964B00' }}>₹{basketItem.price * basketItem.quantity}</span>
                  <button
                    onClick={() => removeFromBasket(basketItem.id)}
                    className="bg-red-500 text-white w-6 h-6 rounded-full flex items-center justify-center hover:bg-red-600 transition-colors font-bold text-sm"
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Total and Place Order */}
          <div className="border-t-4 border-secondary/20 pt-8">
            <div className="flex justify-between items-center mb-8">
              <span className="text-[27px] font-black text-accent">Total:</span>
              <span className="text-[31px] font-black" style={{ color: '#964B00' }}>₹{getTotalAmount()}</span>
            </div>
            
            <button
              onClick={handlePlaceOrder}
              disabled={shopStatus === 'closed'}
              className={`w-full py-4 rounded-xl font-bold text-lg text-white transition-all duration-300 shadow-lg ${
                shopStatus === 'closed' 
                  ? 'bg-gray-400 cursor-not-allowed opacity-60' 
                  : 'bg-teal-700 hover:scale-105 hover:shadow-xl'
              }`}
            >
              {shopStatus === 'closed' ? 'SHOP CLOSED' : 'CONTINUE'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function MenuItemCard({
  item,
  onAddToBasket,
}: {
  item: MenuItem
  onAddToBasket: (item: MenuItem) => void
  isActive: boolean
  onCardHover: (id: number | null) => void
}) {
  const [animationKey, setAnimationKey] = useState(0)
  const isUnavailable = !item.is_available

  const handleAddClick = () => {
    if (isUnavailable) return

    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(50)
    }

    setAnimationKey((prev) => prev + 1)
    onAddToBasket(item)
  }

  return (
    <div
      className={`relative overflow-hidden ${isUnavailable ? 'opacity-70' : ''}`}
      style={{
        backgroundColor: '#F4EFEA',
        borderRadius: 24,
        padding: 24,
        boxShadow: '0 12px 32px rgba(0,0,0,0.18), 0 4px 12px rgba(0,0,0,0.10), inset 0 2px 0 rgba(255,255,255,0.7)',
        border: '2px solid rgba(255, 255, 255, 0.5)',
      }}
    >
      {/* Accent Strip (Mandatory) */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: 8,
          borderTopLeftRadius: 24,
          borderBottomLeftRadius: 24,
          background: 'linear-gradient(180deg, #F1D27A 0%, #C46A00 100%)',
          boxShadow: '2px 0 8px rgba(196, 106, 0, 0.3)',
        }}
      />

      <div style={{ paddingLeft: 12 }}>
        {/* Item Title */}
        <h3
          style={{
            color: '#1E2B2E',
            fontWeight: 700,
            fontSize: 22,
            lineHeight: 1.15,
            marginBottom: 8,
          }}
        >
          {item.name}
          {isUnavailable && (
            <span
              style={{
                display: 'block',
                marginTop: 6,
                fontSize: 13,
                fontWeight: 600,
                color: '#C46A00',
              }}
            >
              Currently Unavailable
            </span>
          )}
        </h3>

        {/* Item Description */}
        {item.description && (
          <p
            style={{
              color: '#5F6F73',
              lineHeight: 1.4,
              fontSize: 15,
              marginBottom: 12,
            }}
          >
            {item.description}
          </p>
        )}

        <div className="flex items-center justify-between gap-4">
          {/* Price */}
          <span
            style={{
              color: '#C46A00',
              fontWeight: 700,
              fontSize: 28,
              flexShrink: 0,
            }}
          >
            ₹{item.price}
          </span>

          {/* ADD+ Button */}
          <button
            onClick={handleAddClick}
            disabled={isUnavailable}
            className={`relative overflow-hidden font-bold uppercase tracking-wide ${
              isUnavailable ? 'cursor-not-allowed opacity-60' : 'cursor-pointer active:scale-95'
            } transition-transform duration-100`}
            style={{
              flexGrow: 1,
              borderRadius: 9999,
              padding: '14px 20px',
              background: isUnavailable
                ? 'linear-gradient(180deg, rgba(200,200,200,1) 0%, rgba(170,170,170,1) 100%)'
                : 'linear-gradient(180deg, #FFF4C2 0%, #F3D98A 100%)',
              color: '#000000',
              boxShadow: '0 8px 18px rgba(241, 210, 122, 0.5), inset 0 2px 0 rgba(255,255,255,0.9)',
              border: '2px solid rgba(255, 255, 255, 0.6)',
            }}
            aria-label={isUnavailable ? 'Item unavailable' : 'Add item to order'}
          >
            <div
              key={animationKey}
              className="absolute inset-0 animate-pop pointer-events-none"
              style={{
                borderRadius: 9999,
                background: 'radial-gradient(circle, rgba(255,255,255,0.55) 0%, transparent 70%)',
              }}
            />
            <span className="relative z-10">{isUnavailable ? 'Unavailable' : 'Add+'}</span>
          </button>
        </div>

        <style jsx>{`
          @keyframes pop {
            0% {
              transform: scale(1);
              opacity: 0;
            }
            20% {
              transform: scale(1.03);
              opacity: 0.9;
            }
            100% {
              transform: scale(1.15);
              opacity: 0;
            }
          }
          .animate-pop {
            animation: pop 0.3s ease-out forwards;
          }
        `}</style>
      </div>
    </div>
  )
}
